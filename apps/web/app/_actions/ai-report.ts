"use server";

import { type AiReport, type Period, periodSchema } from "@finance-ai/shared";
import { api, ApiError } from "@/app/_lib/api";

export const generateAiReport = async (
  period: Period,
): Promise<AiReport | { error: string }> => {
  try {
    return await api.createAiReport(periodSchema.parse(period));
  } catch (error) {
    // Em produção o Next esconde a mensagem de erros lançados, então o aviso
    // de limite diário precisa voltar como valor.
    if (error instanceof ApiError && error.status === 429) {
      return { error: error.message };
    }
    throw error;
  }
};
