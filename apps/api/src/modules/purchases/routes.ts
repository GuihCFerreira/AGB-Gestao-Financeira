import {
  purchaseFormSchema,
  purchaseIdSchema,
  purchaseScopeSchema,
  receivableUpdateQuerySchema,
  updatePurchaseSchema,
} from "@agb-finance/shared";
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

  app.put("/purchases/:id", async ({ userId, params, query, body }, reply) => {
    const { id } = paramsSchema.parse(params);
    const { receivableUpdate } = receivableUpdateQuerySchema.parse(query);
    const data = updatePurchaseSchema.parse(body);
    await updatePurchase(db, userId, id, data, receivableUpdate);
    return reply.code(204).send();
  });

  app.delete("/purchases/:id", async ({ userId, params, query }, reply) => {
    const { id } = paramsSchema.parse(params);
    const { scope } = purchaseScopeSchema.parse(query);
    const { receivableUpdate } = receivableUpdateQuerySchema.parse(query);
    await deletePurchase(db, userId, id, scope, receivableUpdate);
    return reply.code(204).send();
  });
};
