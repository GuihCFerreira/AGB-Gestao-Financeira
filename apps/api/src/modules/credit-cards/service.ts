import {
  type CreditCardForm,
  getClosingDate,
  getDueDate,
  getInvoiceStatus,
  getOpenInvoiceMonth,
  getSubscriptionInvoiceMonth,
  getToday,
  type Invoice,
  type InvoicePurchase,
  InvoiceStatus,
  startOfDay,
  TransactionPaymentMethod,
} from "@agb-finance/shared";
import type { CreditCard, Prisma, PrismaClient } from "@prisma/client";
import { HttpError } from "../../lib/errors";
import { sumAmounts } from "../../lib/amounts";
import { getInvoiceForecast } from "../subscriptions/service";
import { getCreditCard, getInvoiceLock } from "./invoices";

const assertNameIsAvailable = async (
  db: Prisma.TransactionClient,
  userId: string,
  name: string,
  ignoredId?: string,
) => {
  const count = await db.creditCard.count({
    where: {
      userId,
      name: { equals: name, mode: "insensitive" },
      id: { not: ignoredId },
    },
  });
  if (count > 0) throw new HttpError(409, "Já existe um cartão com esse nome.");
};

/**
 * Liga ao primeiro cartão as assinaturas marcadas como cartão antes de ele
 * existir, junto com os lançamentos ainda não pagos que elas já geraram.
 */
const adoptSubscriptions = async (
  tx: Prisma.TransactionClient,
  card: CreditCard,
) => {
  const { userId, id: creditCardId } = card;
  await tx.subscription.updateMany({
    where: { userId, chargeToCreditCard: true, creditCardId: null },
    data: { creditCardId },
  });
  const transactions = await tx.transaction.findMany({
    where: {
      userId,
      subscriptionId: { not: null },
      paymentMethod: TransactionPaymentMethod.CREDIT_CARD,
      creditCardId: null,
      settledOn: null,
    },
    include: { subscription: true },
  });
  for (const { id, referenceMonth, subscription } of transactions) {
    await tx.transaction.update({
      where: { id },
      data: {
        creditCardId,
        // Pela regra da assinatura, cada mês cai em uma fatura diferente.
        invoiceMonth: getSubscriptionInvoiceMonth(
          referenceMonth!,
          subscription!.day,
          card,
        ),
        referenceMonth: null,
      },
    });
  }
};

export const createCreditCard = (
  db: PrismaClient,
  userId: string,
  data: CreditCardForm,
) =>
  db.$transaction(async (tx) => {
    await assertNameIsAvailable(tx, userId, data.name);
    const isFirst = (await tx.creditCard.count({ where: { userId } })) === 0;
    const card = await tx.creditCard.create({
      data: { ...data, userId, lastAccessedAt: new Date() },
    });
    if (isFirst) await adoptSubscriptions(tx, card);
    return card;
  });

export const updateCreditCard = (
  db: PrismaClient,
  userId: string,
  id: string,
  data: CreditCardForm,
) =>
  db.$transaction(async (tx) => {
    const card = await getCreditCard(tx, userId, id);
    await assertNameIsAvailable(tx, userId, data.name, id);
    // Outros dias mudariam faturas que já existem, inclusive as fechadas.
    const changesCycle =
      data.closingDay !== card.closingDay || data.dueDay !== card.dueDay;
    if (
      changesCycle &&
      (await tx.transaction.count({ where: { creditCardId: id } })) > 0
    ) {
      throw new HttpError(
        409,
        "O cartão já tem lançamentos, então os dias de fechamento e vencimento não podem mudar.",
      );
    }
    await tx.creditCard.update({ where: { id }, data });
  });

/**
 * Exclui um cartão sem lançamentos. As assinaturas canceladas ou encerradas que
 * eram dele continuam no histórico, sem cartão.
 */
export const deleteCreditCard = (
  db: PrismaClient,
  userId: string,
  id: string,
) =>
  db.$transaction(async (tx) => {
    // Segura o cartão, para ele não receber nada entre a conferência e a exclusão.
    await tx.$queryRaw`SELECT "id" FROM "CreditCard" WHERE "id" = ${id} FOR UPDATE`;
    await getCreditCard(tx, userId, id);
    if ((await tx.transaction.count({ where: { creditCardId: id } })) > 0) {
      throw new HttpError(
        409,
        "O cartão tem lançamentos, então não pode ser excluído.",
      );
    }
    const activeSubscriptions = await tx.subscription.count({
      where: {
        creditCardId: id,
        canceledAt: null,
        OR: [{ endDate: null }, { endDate: { gte: getToday() } }],
      },
    });
    if (activeSubscriptions > 0) {
      throw new HttpError(
        409,
        "O cartão tem assinaturas ativas. Troque o cartão delas ou cancele antes de excluir.",
      );
    }
    await tx.creditCard.delete({ where: { id } });
  });

const invoiceTransactionInclude = {
  category: true,
  purchase: {
    include: { transactions: { select: { amount: true, invoiceMonth: true } } },
  },
} satisfies Prisma.TransactionInclude;

const toInvoicePurchase = (
  {
    purchase,
    installment,
  }: Prisma.TransactionGetPayload<{
    include: typeof invoiceTransactionInclude;
  }>,
  isLocked: (invoiceMonth: string) => boolean,
  openMonth: string,
): InvoicePurchase | null => {
  if (!purchase) return null;
  const months = purchase.transactions.map(({ invoiceMonth }) => invoiceMonth!);
  return {
    id: purchase.id,
    creditCardId: purchase.creditCardId,
    date: purchase.date,
    installment: installment!,
    installments: purchase.installments,
    totalAmount: sumAmounts(purchase.transactions).toNumber(),
    hasLocked: months.some(isLocked),
    hasEditable: months.some((month) => !isLocked(month)),
    hasNext: months.some((month) => month > openMonth),
  };
};

export const getInvoice = async (
  db: PrismaClient,
  userId: string,
  id: string,
  month: string,
): Promise<Invoice> => {
  const card = await getCreditCard(db, userId, id);
  const [transactions, payments, isLocked] = await Promise.all([
    db.transaction.findMany({
      where: { creditCardId: id, invoiceMonth: month },
      include: invoiceTransactionInclude,
    }),
    db.invoicePayment.findMany({
      where: { creditCardId: id, invoiceMonth: month },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
    getInvoiceLock(db, card),
    db.creditCard.update({
      where: { id },
      data: { lastAccessedAt: new Date() },
    }),
  ]);
  const status = getInvoiceStatus(month, card);
  const forecast =
    status === InvoiceStatus.FUTURE
      ? await getInvoiceForecast(db, card, month)
      : [];
  const openMonth = getOpenInvoiceMonth(card);

  const items = [
    ...transactions.map((transaction) => ({
      ...transaction,
      isForecast: false,
      // Nas parcelas, vale a data da compra.
      date: transaction.purchase
        ? startOfDay(transaction.purchase.date)
        : transaction.date,
      purchase: toInvoicePurchase(transaction, isLocked, openMonth),
    })),
    ...forecast.map((item) => ({ ...item, isForecast: true, purchase: null })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  const paidTotal = sumAmounts(payments);
  return {
    month,
    status,
    closingDate: getClosingDate(month, card).toISOString(),
    dueDate: getDueDate(month, card).toISOString(),
    total: sumAmounts(items).toNumber(),
    paidTotal: paidTotal.toNumber(),
    openTotal: sumAmounts(transactions).sub(paidTotal).toNumber(),
    payments: payments.map(({ id, amount, date }) => ({
      id,
      amount: amount.toNumber(),
      date,
    })),
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      amount: item.amount.toNumber(),
      categoryId: item.categoryId,
      categoryName: item.category.name,
      date: item.date.toISOString(),
      isForecast: item.isForecast,
      purchase: item.purchase,
    })),
  };
};
