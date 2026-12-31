import {
  type AiReport,
  periodSchema,
  toReferenceMonth,
} from "@finance-ai/shared";
import type { FastifyPluginAsync } from "fastify";
import type { AppContext } from "../../app";
import { getQuota, reserveReport } from "./quota";
import { createReport } from "./service";

export const aiReportRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db, env },
) => {
  app.get("/ai-reports/quota", ({ userId }) => getQuota(db, userId));

  app.post("/ai-reports", async (request): Promise<AiReport> => {
    const { userId } = request;
    const period = periodSchema.parse(request.body);

    // Registra o uso antes de gerar e devolve a cota se a geração falhar.
    const reservation = await reserveReport(db, userId);
    try {
      const report = await createReport({ db, env, userId, period });
      const referenceMonth = toReferenceMonth(period);
      const { createdAt } = await db.aiReport.update({
        where: { id: reservation.id },
        data: { content: report, referenceMonth },
      });
      return { report, referenceMonth, createdAt: createdAt.toISOString() };
    } catch (error) {
      await db.aiReport.delete({ where: { id: reservation.id } });
      throw error;
    }
  });
};
