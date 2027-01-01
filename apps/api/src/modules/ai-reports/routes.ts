import {
  type AiReport,
  getReportWaitMessage,
  periodSchema,
  toReferenceMonth,
} from "@agb-finance/shared";
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { AppContext } from "../../app";
import { AssistantError } from "../../lib/assistant";
import { recordFailure } from "./failures";
import { getQuota, reserveReport } from "./quota";
import { createReport } from "./service";

export const aiReportRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db, env },
) => {
  app.get("/ai-reports/quota", ({ userId }) => getQuota(db, userId));

  app.post(
    "/ai-reports",
    async (request, reply): Promise<AiReport | FastifyReply> => {
      const { userId } = request;
      const period = periodSchema.parse(request.body);

      // Registra o uso antes de gerar e devolve a cota se a geração falhar.
      const reservation = await reserveReport(db, userId);
      try {
        const report = await createReport({
          db,
          env,
          userId,
          period,
          log: request.log,
        });
        const referenceMonth = toReferenceMonth(period);
        const [{ createdAt }] = await db.$transaction([
          db.aiReport.update({
            where: { id: reservation.id },
            data: { content: report, referenceMonth },
          }),
          db.aiReportFailure.deleteMany({ where: { userId } }),
        ]);
        return { report, referenceMonth, createdAt: createdAt.toISOString() };
      } catch (error) {
        if (error instanceof AssistantError && !error.isConfigError) {
          const retryAt = await recordFailure(db, userId, reservation.id);
          return reply.code(502).send({ error: getReportWaitMessage(retryAt) });
        }
        await db.aiReport.delete({ where: { id: reservation.id } });
        if (!(error instanceof AssistantError)) throw error;
        return reply.code(502).send({
          error:
            "A configuração da IA precisa ser verificada. Confira a chave do OpenRouter na API.",
        });
      }
    },
  );
};
