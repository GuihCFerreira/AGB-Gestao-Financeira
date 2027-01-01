import { periodSchema } from "@agb-finance/shared";
import type { FastifyPluginAsync } from "fastify";
import type { AppContext } from "../../app";
import { getDashboard } from "./service";

export const dashboardRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.get("/dashboard", async (request) => {
    const period = periodSchema.parse(request.query);
    return getDashboard(db, request.userId, period);
  });
};
