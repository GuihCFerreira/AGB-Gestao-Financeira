"use server";

import {
  type ReceivableDepositMode,
  receivableDepositSchema,
  type ReceivableForm,
  receivableFormSchema,
  receivableIdSchema,
  type ReceivablePayment,
  receivablePaymentSchema,
  receivablePersonIdSchema,
  transactionIdSchema,
} from "@agb-finance/shared";
import { revalidatePath } from "next/cache";
import { api, returnConflict } from "@/app/_lib/api";

/** Roda a mudança e atualiza as páginas que mostram contas e saldos. */
const change = async <T>(action: () => Promise<T>) => {
  const result = await returnConflict(action);
  revalidatePath("/receivables", "layout");
  revalidatePath("/transactions");
  revalidatePath("/");
  return result;
};

export const createReceivable = async (params: ReceivableForm) =>
  change(() => api.createReceivable(receivableFormSchema.parse(params)));

export const updateReceivable = async (id: string, params: ReceivableForm) =>
  change(() =>
    api.updateReceivable(
      receivableIdSchema.parse(id),
      receivableFormSchema.parse(params),
    ),
  );

// Sem revalidar: isso recarregaria a página da conta, que não existe mais. Quem
// chama sai dela, e as outras páginas sempre buscam os dados de novo.
export const deleteReceivable = async (id: string) =>
  returnConflict(() => api.deleteReceivable(receivableIdSchema.parse(id)));

export const removeReceivablePerson = async (id: string, personId: string) =>
  change(() =>
    api.removeReceivablePerson(
      receivableIdSchema.parse(id),
      receivablePersonIdSchema.parse(personId),
    ),
  );

export const markPersonAsPaid = async (
  id: string,
  personId: string,
  params: ReceivablePayment,
) =>
  change(() =>
    api.markPersonAsPaid(
      receivableIdSchema.parse(id),
      receivablePersonIdSchema.parse(personId),
      receivablePaymentSchema.parse(params),
    ),
  );

export const unmarkPersonAsPaid = async (id: string, personId: string) =>
  change(() =>
    api.unmarkPersonAsPaid(
      receivableIdSchema.parse(id),
      receivablePersonIdSchema.parse(personId),
    ),
  );

export const depositReceivable = async (
  id: string,
  mode: ReceivableDepositMode,
) =>
  change(() =>
    api.depositReceivable(
      receivableIdSchema.parse(id),
      receivableDepositSchema.parse({ mode }).mode,
    ),
  );

export const undoReceivableDeposit = async (id: string, depositId: string) =>
  change(() =>
    api.undoReceivableDeposit(
      receivableIdSchema.parse(id),
      transactionIdSchema.parse(depositId),
    ),
  );
