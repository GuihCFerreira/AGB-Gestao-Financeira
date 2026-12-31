"use server";

import {
  movePiggyBankSchema,
  type PiggyBankEntryForm,
  piggyBankEntryFormSchema,
  type PiggyBankForm,
  piggyBankFormSchema,
  piggyBankIdSchema,
  transactionIdSchema,
} from "@finance-ai/shared";
import { revalidatePath } from "next/cache";
import { api, returnConflict } from "@/app/_lib/api";

/** Roda a mudança e atualiza as páginas, que todas usam a lista de cofrinhos. */
const change = async (action: () => Promise<unknown>) => {
  const { error } = await returnConflict(action);
  revalidatePath("/", "layout");
  return { error };
};

export const upsertPiggyBank = async (params: PiggyBankForm, id?: string) => {
  const data = piggyBankFormSchema.parse(params);
  return change(() =>
    id
      ? api.updatePiggyBank(piggyBankIdSchema.parse(id), data)
      : api.createPiggyBank(data),
  );
};

// Sem revalidar: isso recarregaria a página do cofrinho, que não existe mais.
// Quem chama sai dela, e as outras páginas sempre buscam os dados de novo.
export const deletePiggyBank = async (id: string) =>
  returnConflict(() => api.deletePiggyBank(piggyBankIdSchema.parse(id)));

export const setPiggyBankArchived = async (id: string, isArchived: boolean) =>
  change(() => {
    const piggyBankId = piggyBankIdSchema.parse(id);
    return isArchived
      ? api.archivePiggyBank(piggyBankId)
      : api.unarchivePiggyBank(piggyBankId);
  });

export const depositInPiggyBank = async (
  id: string,
  params: PiggyBankEntryForm,
) =>
  change(() =>
    api.depositInPiggyBank(
      piggyBankIdSchema.parse(id),
      piggyBankEntryFormSchema.parse(params),
    ),
  );

export const withdrawFromPiggyBank = async (
  id: string,
  params: PiggyBankEntryForm,
) =>
  change(() =>
    api.withdrawFromPiggyBank(
      piggyBankIdSchema.parse(id),
      piggyBankEntryFormSchema.parse(params),
    ),
  );

export const moveInvestment = async (
  transactionId: string,
  piggyBankId: string,
) =>
  change(() =>
    api.moveInvestment(
      transactionIdSchema.parse(transactionId),
      movePiggyBankSchema.parse({ piggyBankId }),
    ),
  );
