import {
  addMonths,
  getChargeDate,
  getInstallmentAmounts,
  getInvoiceMonth,
  getOpenInvoiceMonth,
  PurchaseAmountType,
  type PurchaseForm,
  PurchaseScope,
  ReceivableExpenseType,
  type ReceivableUpdate,
  splitAmount,
  toCents,
  TransactionPaymentMethod,
  TransactionType,
  type UpdatePurchase,
} from "@agb-finance/shared";
import type { CreditCard, Prisma, PrismaClient } from "@prisma/client";
import { HttpError } from "../../lib/errors";
import { assertCategory } from "../categories/service";
import {
  assertInvoicesCoverPayments,
  getCreditCard,
  getInvoiceLock,
} from "../credit-cards/invoices";
import {
  assertExpenseIsNotLinked,
  changeExpense,
} from "../receivables/linked-expense";

/** Parcelas de uma compra, cada uma em uma fatura consecutiva. */
const buildInstallments = (
  { name, categoryId, date, ...purchase }: PurchaseForm,
  card: CreditCard,
  purchaseId: string,
) => {
  const firstInvoice = getInvoiceMonth(date, card);
  const [purchaseMonth, day] = [date.slice(0, 7), Number(date.slice(8))];
  return getInstallmentAmounts(purchase).map((amount, index) => ({
    userId: card.userId,
    creditCardId: card.id,
    purchaseId,
    installment: index + 1,
    invoiceMonth: addMonths(firstInvoice, index),
    date: getChargeDate(addMonths(purchaseMonth, index), day),
    name,
    categoryId,
    amount,
    type: TransactionType.EXPENSE,
    paymentMethod: TransactionPaymentMethod.CREDIT_CARD,
  }));
};

export const createPurchase = (
  db: PrismaClient,
  userId: string,
  data: PurchaseForm,
) =>
  db.$transaction(async (tx) => {
    const card = await getCreditCard(tx, userId, data.creditCardId);
    await assertCategory(tx, userId, data.categoryId, TransactionType.EXPENSE);
    const { id } = await tx.purchase.create({
      data: {
        userId,
        creditCardId: card.id,
        date: data.date,
        installments: data.installments,
      },
    });
    await tx.transaction.createMany({
      data: buildInstallments(data, card, id),
    });
    return id;
  });

/** Busca a compra e separa as parcelas que o alcance permite mudar. */
const getPurchase = async (
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  scope: PurchaseScope,
) => {
  const purchase = await tx.purchase.findFirst({
    where: { id, userId },
    include: {
      creditCard: true,
      transactions: { orderBy: { installment: "asc" } },
    },
  });
  if (!purchase) throw new HttpError(404, "Compra não encontrada");

  const openMonth = getOpenInvoiceMonth(purchase.creditCard);
  const isInvoiceLocked = await getInvoiceLock(tx, purchase.creditCard);
  const isLocked = (installment: (typeof purchase.transactions)[number]) =>
    isInvoiceLocked(installment.invoiceMonth!);
  const isAffected = (installment: (typeof purchase.transactions)[number]) =>
    !isLocked(installment) &&
    (scope === PurchaseScope.ALL || installment.invoiceMonth! > openMonth);

  const affected = purchase.transactions.filter(isAffected);
  if (affected.length === 0) {
    throw new HttpError(
      409,
      scope === PurchaseScope.ALL
        ? "Todas as parcelas estão em faturas fechadas ou pagas e não podem mudar."
        : "Não há parcelas depois da fatura aberta.",
    );
  }
  return {
    purchase,
    affected,
    kept: purchase.transactions.filter((item) => !isAffected(item)),
    hasLocked: purchase.transactions.some(isLocked),
  };
};

const sumCents = (items: { amount: Prisma.Decimal }[]) =>
  items.reduce((sum, { amount }) => sum + toCents(amount.toNumber()), 0);

/** Novos valores das parcelas atingidas, ou `null` se eles não mudam. */
const getNewAmounts = (
  { amount, amountType }: PurchaseForm,
  affected: { amount: Prisma.Decimal }[],
  kept: { amount: Prisma.Decimal }[],
) => {
  if (amountType === PurchaseAmountType.INSTALLMENT) {
    return affected.map(() => toCents(amount) / 100);
  }
  const keptCents = sumCents(kept);
  // O mesmo total não redistribui parcelas que já tinham valores diferentes.
  if (toCents(amount) === keptCents + sumCents(affected)) return null;

  const remainingCents = toCents(amount) - keptCents;
  if (remainingCents < affected.length) {
    throw new HttpError(
      409,
      "O valor total é baixo demais: ele precisa cobrir as parcelas que não vão mudar.",
    );
  }
  return splitAmount(remainingCents / 100, affected.length);
};

const updateInstallments = async (
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  { scope, ...data }: UpdatePurchase,
) => {
  const { purchase, affected, kept, hasLocked } = await getPurchase(
    tx,
    userId,
    id,
    scope,
  );
  await assertCategory(tx, userId, data.categoryId, TransactionType.EXPENSE);

  const changesInvoices =
    data.date !== purchase.date ||
    data.creditCardId !== purchase.creditCardId ||
    data.installments !== purchase.installments;
  if (changesInvoices) {
    if (hasLocked || scope !== PurchaseScope.ALL) {
      throw new HttpError(
        409,
        "A data, o cartão e o número de parcelas só mudam na compra toda, sem parcelas em faturas fechadas ou pagas.",
      );
    }
    const card = await getCreditCard(tx, userId, data.creditCardId);
    await tx.transaction.deleteMany({ where: { purchaseId: id } });
    await tx.purchase.update({
      where: { id },
      data: {
        creditCardId: card.id,
        date: data.date,
        installments: data.installments,
      },
    });
    await tx.transaction.createMany({
      data: buildInstallments(data, card, id),
    });
    await assertInvoicesCoverPayments(tx, [purchase.creditCardId, card.id]);
    return;
  }

  const amounts = getNewAmounts(data, affected, kept);
  for (const [index, installment] of affected.entries()) {
    await tx.transaction.update({
      where: { id: installment.id },
      data: {
        name: data.name,
        categoryId: data.categoryId,
        amount: amounts?.[index],
      },
    });
  }
  await assertInvoicesCoverPayments(tx, [purchase.creditCardId]);
};

export const updatePurchase = (
  db: PrismaClient,
  userId: string,
  id: string,
  data: UpdatePurchase,
  receivableUpdate?: ReceivableUpdate,
) =>
  db.$transaction((tx) =>
    changeExpense(
      tx,
      userId,
      { type: ReceivableExpenseType.PURCHASE, id },
      receivableUpdate,
      () => updateInstallments(tx, userId, id, data),
    ),
  );

const deleteInstallments = async (
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  scope: PurchaseScope,
) => {
  const { purchase, affected, kept, hasLocked } = await getPurchase(
    tx,
    userId,
    id,
    scope,
  );
  if (kept.length === 0) {
    const link = { type: ReceivableExpenseType.PURCHASE, id };
    await assertExpenseIsNotLinked(tx, link);
  }
  await tx.transaction.deleteMany({
    where: { id: { in: affected.map((installment) => installment.id) } },
  });
  if (kept.length === 0) {
    await tx.purchase.delete({ where: { id } });
  } else if (!hasLocked) {
    // Sem parcelas travadas, a compra ainda pode ser refeita por inteiro, e o
    // número de parcelas não pode trazer de volta as excluídas.
    await tx.purchase.update({
      where: { id },
      data: { installments: kept.length },
    });
  }
  await assertInvoicesCoverPayments(tx, [purchase.creditCardId]);
};

export const deletePurchase = (
  db: PrismaClient,
  userId: string,
  id: string,
  scope: PurchaseScope,
  receivableUpdate?: ReceivableUpdate,
) =>
  db.$transaction((tx) =>
    changeExpense(
      tx,
      userId,
      { type: ReceivableExpenseType.PURCHASE, id },
      receivableUpdate,
      () => deleteInstallments(tx, userId, id, scope),
    ),
  );
