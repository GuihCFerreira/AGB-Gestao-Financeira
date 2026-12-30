import {
  AI_REPORT_DAILY_LIMIT,
  type AiReport,
  monthQuerySchema,
} from "@finance-ai/shared";
import { subDays } from "date-fns";
import type { FastifyPluginAsync } from "fastify";
import type { AppContext } from "../../app";
import { HttpError } from "../../lib/errors";
import { createReport } from "./service";

export const aiReportRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db, env },
) => {
  app.post("/ai-reports", async (request): Promise<AiReport> => {
    const { userId } = request;
    const { month } = monthQuerySchema.parse(request.body);

    const reportsInLastDay = await db.aiReport.count({
      where: { userId, createdAt: { gte: subDays(new Date(), 1) } },
    });
    if (reportsInLastDay >= AI_REPORT_DAILY_LIMIT) {
      throw new HttpError(
        429,
        `Você atingiu o limite de ${AI_REPORT_DAILY_LIMIT} relatórios por dia. Tente novamente mais tarde.`,
      );
    }

    // Registra o uso antes de gerar e devolve a cota se a geração falhar.
    const reservation = await db.aiReport.create({ data: { userId } });
    try {
      return { report: await createReport({ db, env, userId, month }) };
    } catch (error) {
      await db.aiReport.delete({ where: { id: reservation.id } });
      throw error;
    }
  });
};
