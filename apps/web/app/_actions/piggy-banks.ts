"use server";

import {
  type ConfirmPlanMonth,
  confirmPlanMonthSchema,
  movePiggyBankSchema,
  type PiggyBankEntryForm,
  piggyBankEntryFormSchema,
  type PiggyBankForm,
  piggyBankFormSchema,
  piggyBankIdSchema,
  type PiggyBankPlanForm,
  piggyBankPlanFormSchema,
  piggyBankPlanIdSchema,
  transactionIdSchema,
} from "@agb-finance/shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, returnConflict } from "@/app/_lib/api";

/** Roda a mudança e atualiza as páginas, que todas usam a lista de cofrinhos. */
const change = async <T>(action: () => Promise<T>) => {
  const { data, error } = await returnConflict(action);
  revalidatePath("/", "layout");
  return { data, error };
};

/** Devolve o id do cofrinho em `data`. */
export const upsertPiggyBank = async (params: PiggyBankForm, id?: string) => {
  const data = piggyBankFormSchema.parse(params);
  return change(async () => {
    if (!id) return (await api.createPiggyBank(data)).id;
    await api.updatePiggyBank(piggyBankIdSchema.parse(id), data);
    return id;
  });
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

export const generatePiggyBankPlans = async (
  id: string,
  params: PiggyBankPlanForm,
) =>
  change(() =>
    api.generatePiggyBankPlans(
      piggyBankIdSchema.parse(id),
      piggyBankPlanFormSchema.parse(params),
    ),
  );

export const choosePiggyBankPlan = async (id: string, planId: string) =>
  change(() =>
    api.choosePiggyBankPlan(
      piggyBankIdSchema.parse(id),
      piggyBankPlanIdSchema.parse(planId),
    ),
  );

export const deletePiggyBankPlan = async (id: string) =>
  change(() => api.deletePiggyBankPlan(piggyBankIdSchema.parse(id)));

export const confirmPlanMonth = async (id: string, params: ConfirmPlanMonth) =>
  change(() =>
    api.confirmPlanMonth(
      piggyBankIdSchema.parse(id),
      confirmPlanMonthSchema.parse(params),
    ),
  );

export const undoPlanMonth = async (id: string, entryId: number) =>
  change(() =>
    api.undoPlanMonth(
      piggyBankIdSchema.parse(id),
      z.number().int().parse(entryId),
    ),
  );
