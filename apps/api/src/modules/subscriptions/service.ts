import {
  type CancelSubscription,
  getChargeDate,
  getCurrentChargeMonth,
  getCurrentPeriod,
  getNextReferenceMonth,
  getOpenInvoiceMonth,
  getSubscriptionInvoiceMonth,
  isChargedIn,
  type SubscriptionForm,
  SubscriptionScope,
  toReferenceMonth,
  TransactionPaymentMethod,
  TransactionType,
  type UpdateSubscription,
} from "@finance-ai/shared";
import type {
  CreditCard,
  Prisma,
  PrismaClient,
  Subscription,
} from "@prisma/client";
import { HttpError } from "../../lib/errors";
import {
  assertInvoicesCoverPayments,
  getInvoiceLock,
} from "../credit-cards/invoices";

type SubscriptionWithCard = Subscription & { creditCard: CreditCard | null };

const getCurrentReferenceMonth = () => toReferenceMonth(getCurrentPeriod());

/** Dados do lançamento de uma assinatura em um mês. */
const toTransactionData = <Amount>(
  subscription: Pick<
    SubscriptionForm,
    "name" | "category" | "chargeToCreditCard" | "day"
  > & { amount: Amount },
  card: CreditCard | null,
  referenceMonth: string,
) => ({
  name: subscription.name,
  amount: subscription.amount,
  category: subscription.category,
  type: TransactionType.EXPENSE,
  paymentMethod: subscription.chargeToCreditCard
    ? TransactionPaymentMethod.CREDIT_CARD
    : TransactionPaymentMethod.OTHER,
  date: getChargeDate(referenceMonth, subscription.day),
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
          referenceMonth,
        })),
      });
    });
  }
};

const toForecast = (
  subscription: SubscriptionWithCard,
  referenceMonth: string,
) => ({
  ...toTransactionData(subscription, subscription.creditCard, referenceMonth),
  id: `${subscription.id}-${referenceMonth}`,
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
    include: { creditCard: true },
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
        : { referenceMonth: getCurrentReferenceMonth() }),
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
    referenceMonth: transaction.referenceMonth!,
    creditCardId: transaction.creditCardId,
    isLocked,
  };
};

const getEditableTransaction = async (
  tx: Prisma.TransactionClient,
  subscription: SubscriptionWithCard,
) => {
  const transaction = await getCurrentTransaction(tx, subscription);
  if (!transaction || transaction.isLocked) {
    throw new HttpError(
      409,
      "O lançamento deste mês não existe ou está travado. Altere somente os próximos.",
    );
  }
  return transaction;
};

export const updateSubscription = (
  db: PrismaClient,
  userId: string,
  id: string,
  { scope, ...data }: UpdateSubscription,
) =>
  db.$transaction(async (tx) => {
    const subscription = await getActiveSubscription(tx, id, userId);
    const card = await getChosenCard(tx, userId, data);
    if (
      scope === SubscriptionScope.CURRENT &&
      data.endDate !== subscription.endDate
    ) {
      throw new HttpError(
        409,
        "A data da última cobrança vale para a assinatura toda, não só para este mês.",
      );
    }
    let { nextMonth } = subscription;
    if (scope !== SubscriptionScope.NEXT) {
      const current = await getEditableTransaction(tx, subscription);
      const where = { id: current.id };
      // Com outro dia ou cartão, a cobrança da fatura aberta pode ser a do mês
      // seguinte. Ela substitui a atual, para a fatura não receber as duas.
      const newMonth = getCurrentChargeMonth(data.day, card);
      const month =
        newMonth > current.referenceMonth ? newMonth : current.referenceMonth;
      if (nextMonth <= month) nextMonth = getNextReferenceMonth(month);

      // Se a nova regra termina antes desta cobrança, ela deixa de existir.
      const removesCurrent =
        scope === SubscriptionScope.CURRENT_AND_NEXT &&
        !isChargedIn(month, data);
      if (removesCurrent) {
        await tx.transaction.delete({ where });
      } else {
        await tx.transaction.update({
          where,
          data: toTransactionData(data, card, month),
        });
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
      const current = await getEditableTransaction(tx, subscription);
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
