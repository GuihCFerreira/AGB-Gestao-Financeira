import {
  purchaseFormSchema,
  purchaseIdSchema,
  purchaseScopeSchema,
  updatePurchaseSchema,
} from "@finance-ai/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import { createPurchase, deletePurchase, updatePurchase } from "./service";

const paramsSchema = z.object({ id: purchaseIdSchema });

export const purchaseRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.post("/purchases", async ({ userId, body }, reply) => {
    const data = purchaseFormSchema.parse(body);
    const id = await createPurchase(db, userId, data);
    return reply.code(201).send({ id });
  });

  app.put("/purchases/:id", async ({ userId, params, body }, reply) => {
    const { id } = paramsSchema.parse(params);
    const data = updatePurchaseSchema.parse(body);
    await updatePurchase(db, userId, id, data);
    return reply.code(204).send();
  });

  app.delete("/purchases/:id", async ({ userId, params, query }, reply) => {
    const { id } = paramsSchema.parse(params);
    const { scope } = purchaseScopeSchema.parse(query);
    await deletePurchase(db, userId, id, scope);
    return reply.code(204).send();
  });
};
