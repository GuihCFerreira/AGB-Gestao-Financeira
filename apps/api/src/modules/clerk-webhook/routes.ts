import { verifyWebhook } from "@clerk/backend/webhooks";
import type { FastifyPluginAsync } from "fastify";
import type { AppContext } from "../../app";
import { HttpError } from "../../lib/errors";

export const clerkWebhookRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db, env },
) => {
  // A assinatura é calculada sobre o corpo original, então o JSON não é
  // interpretado aqui. O parser só vale dentro deste plugin.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser(
    "application/json",
    { parseAs: "string" },
    (_request, body, done) => done(null, body),
  );

  app.post("/webhooks/clerk", async (request) => {
    const signingSecret = env.CLERK_WEBHOOK_SIGNING_SECRET;
    if (!signingSecret) throw new HttpError(503, "Webhook não configurado");

    const event = await verifyWebhook(
      new Request("http://localhost/webhooks/clerk", {
        method: "POST",
        headers: request.headers as Record<string, string>,
        body: request.body as string,
      }),
      { signingSecret },
    ).catch(() => {
      throw new HttpError(400, "Assinatura inválida");
    });

    if (event.type === "user.deleted" && event.data.id) {
      const where = { userId: event.data.id };
      await db.$transaction([
        db.receivable.deleteMany({ where }),
        db.transaction.deleteMany({ where }),
        db.invoicePayment.deleteMany({ where }),
        db.purchase.deleteMany({ where }),
        db.subscription.deleteMany({ where }),
        db.creditCard.deleteMany({ where }),
        db.category.deleteMany({ where }),
        db.piggyBank.deleteMany({ where }),
        db.aiReport.deleteMany({ where }),
        db.aiReportFailure.deleteMany({ where }),
        db.aiPlanGeneration.deleteMany({ where }),
      ]);
    }
    return { received: true };
  });
};
