"use server";

import {
  type ReceivableUpdate,
  receivableUpdateQuerySchema,
  type TransactionForm,
  transactionFormSchema,
  transactionIdSchema,
} from "@agb-finance/shared";
import { revalidatePath } from "next/cache";
import { api, returnConflict } from "@/app/_lib/api";

const revalidateTransactions = () => {
  revalidatePath("/transactions");
  revalidatePath("/subscriptions");
  revalidatePath("/receivables", "layout");
  revalidatePath("/piggy-banks", "layout");
  revalidatePath("/");
};

export const upsertTransaction = async (
  params: TransactionForm,
  transactionId?: string,
  receivableUpdate?: ReceivableUpdate,
) => {
  const data = transactionFormSchema.parse(params);
  const { error, receivableImpact } = await returnConflict<unknown>(() =>
    transactionId
      ? api.updateTransaction(
          transactionIdSchema.parse(transactionId),
          data,
          receivableUpdateQuerySchema.parse({ receivableUpdate })
            .receivableUpdate,
        )
      : api.createTransaction(data),
  );
  revalidateTransactions();
  return { error, receivableImpact };
};

export const settleTransaction = async (transactionId: string) => {
  await api.settleTransaction(transactionIdSchema.parse(transactionId));
  revalidateTransactions();
};

export const deleteTransaction = async (transactionId: string) => {
  const result = await returnConflict(() =>
    api.deleteTransaction(transactionIdSchema.parse(transactionId)),
  );
  revalidateTransactions();
  return result;
};
