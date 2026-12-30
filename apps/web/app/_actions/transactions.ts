"use server";

import {
  type TransactionForm,
  transactionFormSchema,
  transactionIdSchema,
} from "@finance-ai/shared";
import { revalidatePath } from "next/cache";
import { api } from "@/app/_lib/api";

const revalidateTransactions = () => {
  revalidatePath("/transactions");
  revalidatePath("/subscriptions");
  revalidatePath("/");
};

export const upsertTransaction = async (
  params: TransactionForm,
  transactionId?: string,
) => {
  const data = transactionFormSchema.parse(params);
  if (transactionId) {
    await api.updateTransaction(transactionIdSchema.parse(transactionId), data);
  } else {
    await api.createTransaction(data);
  }
  revalidateTransactions();
};

export const settleTransaction = async (transactionId: string) => {
  await api.settleTransaction(transactionIdSchema.parse(transactionId));
  revalidateTransactions();
};

export const deleteTransaction = async (transactionId: string) => {
  await api.deleteTransaction(transactionIdSchema.parse(transactionId));
  revalidateTransactions();
};
