import {
  type CancelSubscription,
  getChargeDate,
  getCurrentChargeMonth,
  getCurrentPeriod,
  getMonthDateRange,
  getNextReferenceMonth,
  getOpenInvoiceMonth,
  getSubscriptionInvoiceMonth,
  isChargedIn,
  ReceivableExpenseType,
  type ReceivableUpdate,
  type SubscriptionForm,
  SubscriptionScope,
  toDateString,
  toReferenceMonth,
  TransactionPaymentMethod,
  TransactionType,
  type UpdateSubscription,
} from "@agb-finance/shared";
import type {
  Category,
  CreditCard,
  Prisma,
  PrismaClient,
  Subscription,
} from "@prisma/client";
import { HttpError } from "../../lib/errors";
import { assertCategory } from "../categories/service";
import {
  assertInvoicesCoverPayments,
  getInvoiceLock,
} from "../credit-cards/invoices";
import {
  assertExpenseIsNotLinked,
  changeExpense,
} from "../receivables/linked-expense";

type SubscriptionWithCard = Subscription & { creditCard: CreditCard | null };

const getCurrentReferenceMonth = () => toReferenceMonth(getCurrentPeriod());

/** Dados do lançamento de uma assinatura em um mês. */
const toTransactionData = <Amount>(
  subscription: Pick<
    SubscriptionForm,
    "name" | "categoryId" | "chargeToCreditCard" | "day"
  > & { amount: Amount },
  card: CreditCard | null,
  referenceMonth: string,
) => ({
  name: subscription.name,
  amount: subscription.amount,
  categoryId: subscription.categoryId,
  type: TransactionType.EXPENSE,
  paymentMethod: subscription.chargeToCreditCard
    ? TransactionPaymentMethod.CREDIT_CARD
    : TransactionPaymentMethod.OTHER,
  date: getChargeDate(referenceMonth, subscription.day),
  // A cobrança é única por mês ou, no cartão, por fatura.
  referenceMonth: card ? null : referenceMonth,
  creditCardId: card?.id ?? null,
  invoiceMonth: card
    ? getSubscriptionInvoiceMonth(referenceMonth, subscription.day, card)
    : null,
});

/**
 * Gera os lançamentos das assinaturas ativas até o mês atual, incluindo os
 * meses em que o app não foi aberto. No cartão, gera só o da fatura aberta: as
 * que já fecharam não recebem lançamentos. Pode rodar várias vezes sem duplicar.
 */
export const generateTransactions = async (
  db: PrismaClient,
  userId: string,
) => {
  const subscriptions = await db.subscription.findMany({
    where: {
      userId,
      canceledAt: null,
      // A fatura aberta pode receber cobranças do mês que vem.
      nextMonth: { lte: getNextReferenceMonth(getCurrentReferenceMonth()) },
    },
    include: { creditCard: true },
  });

  for (const subscription of subscriptions) {
    const { id, nextMonth, creditCard } = subscription;
    const currentMonth = getCurrentChargeMonth(subscription.day, creditCard);
    if (nextMonth > currentMonth) continue;

    const months: string[] = [];
    let month = nextMonth;
    while (month <= currentMonth) {
      const isInClosedInvoice = creditCard !== null && month < currentMonth;
      if (!isInClosedInvoice && isChargedIn(month, subscription)) {
        months.push(month);
      }
      month = getNextReferenceMonth(month);
    }

    await db.$transaction(async (tx) => {
      // Só uma das execuções simultâneas consegue avançar o nextMonth.
      const { count } = await tx.subscription.updateMany({
        where: { id, nextMonth, canceledAt: null },
        data: { nextMonth: month },
      });
      if (count === 0) return;
      await tx.transaction.createMany({
        data: months.map((referenceMonth) => ({
          ...toTransactionData(subscription, creditCard, referenceMonth),
          userId,
          subscriptionId: id,
        })),
        // Depois de trocas de cartão, a fatura aberta já pode ter a cobrança.
        skipDuplicates: true,
      });
    });
  }
};

const toForecast = (
  subscription: SubscriptionWithCard & { category: Category },
  referenceMonth: string,
) => ({
  ...toTransactionData(subscription, subscription.creditCard, referenceMonth),
  id: `${subscription.id}-${referenceMonth}`,
  category: subscription.category,
});

/**
 * Previsão das cobranças que ainda não foram geradas, até o mês informado. Nada
 * é gravado no banco. O `month` é o da cobrança ou, no cartão, o da fatura.
 */
export const getForecastUntil = async (
  db: PrismaClient,
  userId: string,
  lastMonth: string,
) => {
  const subscriptions = await db.subscription.findMany({
    where: { userId, canceledAt: null },
    include: { creditCard: true, category: true },
  });
  return subscriptions.flatMap((subscription) => {
    const forecast = [];
    let referenceMonth = subscription.nextMonth;
    while (isChargedIn(referenceMonth, subscription)) {
      const charge = toForecast(subscription, referenceMonth);
      const month = charge.invoiceMonth ?? referenceMonth;
      if (month > lastMonth) break;
      forecast.push({ ...charge, month });
      referenceMonth = getNextReferenceMonth(referenceMonth);
    }
    return forecast;
  });
};

/** Previsão das assinaturas em uma fatura futura do cartão. */
export const getInvoiceForecast = async (
  db: PrismaClient,
  card: CreditCard,
  invoiceMonth: string,
) => {
  const forecast = await getForecastUntil(db, card.userId, invoiceMonth);
  return forecast.filter(
    ({ creditCardId, month }) =>
      creditCardId === card.id && month === invoiceMonth,
  );
};

/** Cartão escolhido no formulário, já conferido. */
const getChosenCard = async (
  db: Prisma.TransactionClient,
  userId: string,
  { chargeToCreditCard, creditCardId }: SubscriptionForm,
) => {
  if (!chargeToCreditCard) return null;
  if (creditCardId) {
    const card = await db.creditCard.findFirst({
      where: { id: creditCardId, userId },
    });
    if (!card) throw new HttpError(404, "Cartão não encontrado");
    return card;
  }
  // Sem nenhum cartão, a assinatura será ligada ao primeiro que for criado.
  if ((await db.creditCard.count({ where: { userId } })) > 0) {
    throw new HttpError(409, "Escolha o cartão da assinatura.");
  }
  return null;
};

export const createSubscription = async (
  db: PrismaClient,
  userId: string,
  data: SubscriptionForm,
) => {
  const card = await getChosenCard(db, userId, data);
  await assertCategory(db, userId, data.categoryId, TransactionType.EXPENSE);
  const { id } = await db.subscription.create({
    data: {
      ...data,
      creditCardId: card?.id ?? null,
      userId,
      nextMonth: getCurrentChargeMonth(data.day, card),
    },
  });
  await generateTransactions(db, userId);
  return id;
};

const getActiveSubscription = async (
  tx: Prisma.TransactionClient,
  id: string,
  userId: string,
): Promise<SubscriptionWithCard> => {
  const subscription = await tx.subscription.findFirst({
    where: { id, userId },
    include: { creditCard: true },
  });
  if (!subscription) throw new HttpError(404, "Assinatura não encontrada");
  if (subscription.canceledAt) {
    throw new HttpError(409, "A assinatura já foi cancelada.");
  }
  return subscription;
};

/** Lançamento atual: no cartão, o da fatura aberta; fora dele, o do mês. */
export const getCurrentTransaction = async (
  db: Prisma.TransactionClient,
  { id, creditCard }: SubscriptionWithCard,
) => {
  const transaction = await db.transaction.findFirst({
    where: {
      subscriptionId: id,
      ...(creditCard
        ? {
            creditCardId: creditCard.id,
            invoiceMonth: getOpenInvoiceMonth(creditCard),
          }
        : {
            OR: [
              { referenceMonth: getCurrentReferenceMonth() },
              // Quem saiu do cartão pode ter a deste mês em uma fatura.
              {
                creditCardId: { not: null },
                date: getMonthDateRange(getCurrentPeriod()),
              },
            ],
          }),
    },
    include: { creditCard: true },
    orderBy: { date: "desc" },
  });
  if (!transaction) return null;

  // O cartão é o do lançamento, e não o da assinatura: depois que ela sai do
  // cartão, o do mês pode continuar em uma fatura travada.
  const isLocked = transaction.creditCard
    ? (await getInvoiceLock(db, transaction.creditCard))(
        transaction.invoiceMonth!,
      )
    : transaction.settledOn !== null;
  return {
    id: transaction.id,
    chargeMonth:
      transaction.referenceMonth ?? toDateString(transaction.date).slice(0, 7),
    creditCardId: transaction.creditCardId,
    isLocked,
  };
};

type CurrentTransaction = Awaited<ReturnType<typeof getCurrentTransaction>>;

const assertIsEditable: (
  transaction: CurrentTransaction,
) => asserts transaction is NonNullable<CurrentTransaction> = (transaction) => {
  if (!transaction || transaction.isLocked) {
    throw new HttpError(
      409,
      "O lançamento deste mês não existe ou está travado. Altere somente os próximos.",
    );
  }
};

/** Impede que o lançamento vá para um mês ou fatura que já tem a cobrança. */
const assertIsOnlyCharge = async (
  tx: Prisma.TransactionClient,
  subscriptionId: string,
  id: string,
  {
    referenceMonth,
    creditCardId,
    invoiceMonth,
  }: ReturnType<typeof toTransactionData>,
) => {
  const count = await tx.transaction.count({
    where: {
      subscriptionId,
      id: { not: id },
      referenceMonth,
      creditCardId,
      invoiceMonth,
    },
  });
  if (count > 0) {
    throw new HttpError(
      409,
      "Já há uma cobrança desta assinatura nesse mês ou fatura. Altere somente os próximos.",
    );
  }
};

export const updateSubscription = (
  db: PrismaClient,
  userId: string,
  id: string,
  { scope, ...data }: UpdateSubscription,
  receivableUpdate?: ReceivableUpdate,
) =>
  db.$transaction(async (tx) => {
    const subscription = await getActiveSubscription(tx, id, userId);
    const card = await getChosenCard(tx, userId, data);
    await assertCategory(tx, userId, data.categoryId, TransactionType.EXPENSE);
    if (
      scope === SubscriptionScope.CURRENT &&
      data.endDate !== subscription.endDate
    ) {
      throw new HttpError(
        409,
        "A data da última cobrança vale para a assinatura toda, não só para este mês.",
      );
    }
    const current = await getCurrentTransaction(tx, subscription);
    let { nextMonth } = subscription;
    // Mês da cobrança atual pela nova regra.
    let month = getCurrentChargeMonth(data.day, card);
    if (card && current && card.id === subscription.creditCardId) {
      // No mesmo cartão, a fatura aberta continua com uma única cobrança, e a
      // próxima é a da fatura seguinte, mesmo que o novo dia passe do fechamento.
      nextMonth = getNextReferenceMonth(month);
    } else if (scope !== SubscriptionScope.NEXT) {
      if (current && current.chargeMonth > month) month = current.chargeMonth;
      if (nextMonth <= month) nextMonth = getNextReferenceMonth(month);
    }

    if (scope !== SubscriptionScope.NEXT) {
      assertIsEditable(current);
      const where = { id: current.id };
      const link = { type: ReceivableExpenseType.TRANSACTION, id: current.id };

      // Se a nova regra termina antes desta cobrança, ela deixa de existir.
      const removesCurrent =
        scope === SubscriptionScope.CURRENT_AND_NEXT &&
        !isChargedIn(month, data);
      if (removesCurrent) {
        await assertExpenseIsNotLinked(tx, link);
        await tx.transaction.delete({ where });
      } else {
        const charge = toTransactionData(data, card, month);
        await assertIsOnlyCharge(tx, id, current.id, charge);
        await changeExpense(tx, userId, link, receivableUpdate, () =>
          tx.transaction.update({ where, data: charge }),
        );
      }
      if (current.creditCardId) {
        await assertInvoicesCoverPayments(tx, [current.creditCardId]);
      }
    }
    if (scope !== SubscriptionScope.CURRENT) {
      await tx.subscription.update({
        where: { id },
        data: { ...data, creditCardId: card?.id ?? null, nextMonth },
      });
    }
  });

export const cancelSubscription = (
  db: PrismaClient,
  userId: string,
  id: string,
  { scope }: CancelSubscription,
) =>
  db.$transaction(async (tx) => {
    const subscription = await getActiveSubscription(tx, id, userId);
    if (scope === SubscriptionScope.CURRENT_AND_NEXT) {
      const current = await getCurrentTransaction(tx, subscription);
      assertIsEditable(current);
      await assertExpenseIsNotLinked(tx, {
        type: ReceivableExpenseType.TRANSACTION,
        id: current.id,
      });
      await tx.transaction.delete({ where: { id: current.id } });
      if (current.creditCardId) {
        await assertInvoicesCoverPayments(tx, [current.creditCardId]);
      }
    }
    await tx.subscription.update({
      where: { id },
      data: { canceledAt: new Date() },
    });
  });
