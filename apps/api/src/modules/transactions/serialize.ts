import { isPlannedDate, type Transaction } from "@finance-ai/shared";
import type { Transaction as TransactionRecord } from "@prisma/client";

export const serializeTransaction = (
  transaction: TransactionRecord,
): Transaction => ({
  id: transaction.id,
  name: transaction.name,
  type: transaction.type,
  amount: transaction.amount.toNumber(),
  category: transaction.category,
  paymentMethod: transaction.paymentMethod,
  date: transaction.date.toISOString(),
  isPlanned: isPlannedDate(transaction.date),
  createdAt: transaction.createdAt.toISOString(),
  updatedAt: transaction.updatedAt.toISOString(),
});
