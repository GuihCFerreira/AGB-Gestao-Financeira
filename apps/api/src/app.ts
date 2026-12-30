import type { PrismaClient } from "@prisma/client";
import Fastify from "fastify";
import type { Env } from "./env";
import { createAuthenticate } from "./lib/auth";
import { errorHandler } from "./lib/errors";
import { aiReportRoutes } from "./modules/ai-reports/routes";
import { clerkWebhookRoutes } from "./modules/clerk-webhook/routes";
import { creditCardRoutes } from "./modules/credit-cards/routes";
import { dashboardRoutes } from "./modules/dashboard/routes";
import { purchaseRoutes } from "./modules/purchases/routes";
import { receivableRoutes } from "./modules/receivables/routes";
import { subscriptionRoutes } from "./modules/subscriptions/routes";
import { generateTransactions } from "./modules/subscriptions/service";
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
    // Põe os lançamentos das assinaturas em dia antes de qualquer rota. Assim,
    // uma edição nunca afeta meses passados que ainda não tinham sido gerados.
    privateApp.addHook("preHandler", async ({ userId }) =>
      generateTransactions(context.db, userId),
    );
    privateApp.register(transactionRoutes, context);
    privateApp.register(creditCardRoutes, context);
    privateApp.register(purchaseRoutes, context);
    privateApp.register(subscriptionRoutes, context);
    privateApp.register(receivableRoutes, context);
    privateApp.register(dashboardRoutes, context);
    privateApp.register(aiReportRoutes, context);
  });

  return app;
};
