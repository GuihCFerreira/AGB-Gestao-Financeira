import { categoryFormSchema, categoryIdSchema } from "@agb-finance/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import {
  createCategory,
  deleteCategory,
  getCategories,
  renameCategory,
} from "./service";

const paramsSchema = z.object({ id: categoryIdSchema });

export const categoryRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.get("/categories", ({ userId }) => getCategories(db, userId));

  app.post("/categories", async ({ userId, body }, reply) => {
    const data = categoryFormSchema.parse(body);
    const { id } = await createCategory(db, userId, data);
    return reply.code(201).send({ id });
  });

  app.put("/categories/:id", async ({ userId, params, body }, reply) => {
    const { id } = paramsSchema.parse(params);
    const data = categoryFormSchema.parse(body);
    await renameCategory(db, userId, id, data);
    return reply.code(204).send();
  });

  app.delete("/categories/:id", async ({ userId, params }, reply) => {
    const { id } = paramsSchema.parse(params);
    await deleteCategory(db, userId, id);
    return reply.code(204).send();
  });
};
