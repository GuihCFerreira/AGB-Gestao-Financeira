import {
  type CancelSubscription,
  getChargeDate,
  getCurrentPeriod,
  getNextReferenceMonth,
  isChargedIn,
  type Period,
  type SubscriptionForm,
  SubscriptionScope,
  toReferenceMonth,
  TransactionPaymentMethod,
  TransactionType,
  type UpdateSubscription,
} from "@finance-ai/shared";
import type { Prisma, PrismaClient, Subscription } from "@prisma/client";
import { HttpError } from "../../lib/errors";

export const getCurrentReferenceMonth = () =>
  toReferenceMonth(getCurrentPeriod());

/** Dados do lançamento de uma assinatura em um mês. */
export const toTransactionData = <Amount>(
  subscription: Omit<SubscriptionForm, "amount" | "endDate"> & {
    amount: Amount;
  },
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
});

/**
 * Gera os lançamentos das assinaturas ativas até o mês atual, incluindo os
 * meses em que o app não foi aberto. Pode rodar várias vezes sem duplicar.
 */
export const generateTransactions = async (
  db: PrismaClient,
  userId: string,
) => {
  const currentMonth = getCurrentReferenceMonth();
  const subscriptions = await db.subscription.findMany({
    where: { userId, canceledAt: null, nextMonth: { lte: currentMonth } },
  });

  for (const subscription of subscriptions) {
    const { id, nextMonth } = subscription;
    const months: string[] = [];
    let month = nextMonth;
    while (month <= currentMonth) {
      if (isChargedIn(month, subscription)) months.push(month);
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
          ...toTransactionData(subscription, referenceMonth),
          userId,
          subscriptionId: id,
          referenceMonth,
        })),
      });
    });
  }
};

/** Previsão das assinaturas em um mês futuro. Nada é gravado no banco. */
export const getForecast = async (
  db: PrismaClient,
  userId: string,
  period: Period,
) => {
  const referenceMonth = toReferenceMonth(period);
  if (referenceMonth <= getCurrentReferenceMonth()) return [];

  const subscriptions = await db.subscription.findMany({
    where: { userId, canceledAt: null },
  });
  return subscriptions
    .filter((subscription) => isChargedIn(referenceMonth, subscription))
    .map((subscription) => ({
      ...toTransactionData(subscription, referenceMonth),
      id: `${subscription.id}-${referenceMonth}`,
      createdAt: subscription.createdAt,
      updatedAt: subscription.updatedAt,
    }));
};

const getActiveSubscription = async (
  tx: Prisma.TransactionClient,
  id: string,
  userId: string,
): Promise<Subscription> => {
  const subscription = await tx.subscription.findFirst({
    where: { id, userId },
  });
  if (!subscription) throw new HttpError(404, "Assinatura não encontrada");
  if (subscription.canceledAt) {
    throw new HttpError(409, "A assinatura já foi cancelada.");
  }
  return subscription;
};

const getEditableTransactionFilter = (subscriptionId: string) => ({
  subscriptionId,
  referenceMonth: getCurrentReferenceMonth(),
  isLocked: false,
});

const assertCurrentTransactionChanged = ({ count }: Prisma.BatchPayload) => {
  if (count === 0) {
    throw new HttpError(
      409,
      "O lançamento deste mês não existe ou está travado. Altere somente os próximos.",
    );
  }
};

export const updateSubscription = (
  db: PrismaClient,
  userId: string,
  id: string,
  { scope, ...data }: UpdateSubscription,
) =>
  db.$transaction(async (tx) => {
    const { endDate } = await getActiveSubscription(tx, id, userId);
    if (scope === SubscriptionScope.CURRENT && data.endDate !== endDate) {
      throw new HttpError(
        409,
        "A data da última cobrança vale para a assinatura toda, não só para este mês.",
      );
    }
    if (scope !== SubscriptionScope.NEXT) {
      const currentMonth = getCurrentReferenceMonth();
      const where = getEditableTransactionFilter(id);
      // Se a nova regra termina antes da cobrança deste mês, ela deixa de existir.
      const removesCurrent =
        scope === SubscriptionScope.CURRENT_AND_NEXT &&
        !isChargedIn(currentMonth, data);
      assertCurrentTransactionChanged(
        removesCurrent
          ? await tx.transaction.deleteMany({ where })
          : await tx.transaction.updateMany({
              where,
              data: toTransactionData(data, currentMonth),
            }),
      );
    }
    if (scope !== SubscriptionScope.CURRENT) {
      await tx.subscription.update({ where: { id }, data });
    }
  });

export const cancelSubscription = (
  db: PrismaClient,
  userId: string,
  id: string,
  { scope }: CancelSubscription,
) =>
  db.$transaction(async (tx) => {
    await getActiveSubscription(tx, id, userId);
    if (scope === SubscriptionScope.CURRENT_AND_NEXT) {
      assertCurrentTransactionChanged(
        await tx.transaction.deleteMany({
          where: getEditableTransactionFilter(id),
        }),
      );
    }
    await tx.subscription.update({
      where: { id },
      data: { canceledAt: new Date() },
    });
  });
