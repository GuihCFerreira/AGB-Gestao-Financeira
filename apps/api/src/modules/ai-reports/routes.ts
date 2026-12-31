import { type AiReport, periodSchema } from "@finance-ai/shared";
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
      return { report: await createReport({ db, env, userId, period }) };
    } catch (error) {
      await db.aiReport.delete({ where: { id: reservation.id } });
      throw error;
    }
  });
};
