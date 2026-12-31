"use server";

import { type AiReport, type Period, periodSchema } from "@finance-ai/shared";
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
    // Em produção o Next esconde a mensagem de erros lançados, então o aviso
    // de limite precisa voltar como valor.
    if (error instanceof ApiError && error.status === 429) {
      revalidatePath("/");
      return { error: error.message };
    }
    throw error;
  }
};
