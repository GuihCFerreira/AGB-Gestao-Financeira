import type { Transaction } from "@agb-finance/shared";
import type { Prisma } from "@prisma/client";

export const transactionInclude = {
  category: true,
  reimbursedPeople: { select: { receivableId: true }, take: 1 },
} satisfies Prisma.TransactionInclude;

export const serializeTransaction = (
  transaction: Prisma.TransactionGetPayload<{
    include: typeof transactionInclude;
  }>,
): Transaction => ({
  id: transaction.id,
  name: transaction.name,
  type: transaction.type,
  amount: transaction.amount.toNumber(),
  categoryId: transaction.categoryId,
  categoryName: transaction.category.name,
  paymentMethod: transaction.paymentMethod,
  date: transaction.date.toISOString(),
  isSettled: transaction.settledOn !== null,
  creditCardId: transaction.creditCardId,
  invoiceMonth: transaction.invoiceMonth,
  piggyBankId: transaction.piggyBankId,
  receivableId: transaction.reimbursedPeople[0]?.receivableId ?? null,
  createdAt: transaction.createdAt.toISOString(),
  updatedAt: transaction.updatedAt.toISOString(),
});
