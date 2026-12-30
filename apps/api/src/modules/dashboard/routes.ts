import { monthQuerySchema } from "@finance-ai/shared";
import type { FastifyPluginAsync } from "fastify";
import type { AppContext } from "../../app";
import { getDashboard } from "./service";

export const dashboardRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.get("/dashboard", async (request) => {
    const { month } = monthQuerySchema.parse(request.query);
    return getDashboard(db, request.userId, month);
  });
};
