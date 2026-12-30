import type { PrismaClient } from "@prisma/client";
import Fastify from "fastify";
import type { Env } from "./env";
import { createAuthenticate } from "./lib/auth";
import { errorHandler } from "./lib/errors";
import { aiReportRoutes } from "./modules/ai-reports/routes";
import { clerkWebhookRoutes } from "./modules/clerk-webhook/routes";
import { dashboardRoutes } from "./modules/dashboard/routes";
import { transactionRoutes } from "./modules/transactions/routes";

export interface AppContext {
  env: Env;
  db: PrismaClient;
}

export const buildApp = (context: AppContext) => {
  const app = Fastify({ logger: context.env.NODE_ENV !== "test" });

  app.setErrorHandler(errorHandler);
  app.decorateRequest("userId", "");

  // Rotas públicas
  app.get("/health", async () => ({ status: "ok" }));
  app.register(clerkWebhookRoutes, context);

  // Rotas que exigem um usuário autenticado
  app.register(async (privateApp) => {
    privateApp.addHook("onRequest", createAuthenticate(context.env));
    privateApp.register(transactionRoutes, context);
    privateApp.register(dashboardRoutes, context);
    privateApp.register(aiReportRoutes, context);
  });

  return app;
};
