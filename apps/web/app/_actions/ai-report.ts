"use server";

import { type AiReport, type Period, periodSchema } from "@agb-finance/shared";
import { api, ApiError } from "@/app/_lib/api";
import { revalidatePath } from "next/cache";

export const generateAiReport = async (
  period: Period,
): Promise<AiReport | { error: string }> => {
  try {
    const report = await api.createAiReport(periodSchema.parse(period));
    revalidatePath("/");
    return report;
  } catch (error) {
    // Em produção o Next esconde a mensagem de erros lançados, então os
    // avisos de limite (429) e de falha da IA (502) precisam voltar como valor.
    if (error instanceof ApiError && [429, 502].includes(error.status)) {
      revalidatePath("/");
      return { error: error.message };
    }
    throw error;
  }
};
