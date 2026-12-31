import {
  piggyBankIdSchema,
  piggyBankPlanFormSchema,
  piggyBankPlanIdSchema,
} from "@finance-ai/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import { choosePlan, deleteActivePlan, generatePlans } from "./service";

const paramsSchema = z.object({ id: piggyBankIdSchema });
const planParamsSchema = paramsSchema.extend({ planId: piggyBankPlanIdSchema });

export const piggyBankPlanRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  context,
) => {
  app.post(
    "/piggy-banks/:id/plans",
    async ({ userId, params, body, log }, reply) => {
      await generatePlans({
        ...context,
        userId,
        piggyBankId: paramsSchema.parse(params).id,
        form: piggyBankPlanFormSchema.parse(body),
        onError: (error) => log.error(error),
      });
      return reply.code(204).send();
    },
  );

  app.post(
    "/piggy-banks/:id/plans/:planId/choice",
    async ({ userId, params }, reply) => {
      const { id, planId } = planParamsSchema.parse(params);
      await choosePlan(context.db, userId, id, planId);
      return reply.code(204).send();
    },
  );

  app.delete("/piggy-banks/:id/plan", async ({ userId, params }, reply) => {
    const { id } = paramsSchema.parse(params);
    await deleteActivePlan(context.db, userId, id);
    return reply.code(204).send();
  });
};
