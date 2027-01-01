import {
  type CreditCard,
  creditCardFormSchema,
  creditCardIdSchema,
  invoicePaymentIdSchema,
  invoicePaymentFormSchema,
  referenceMonthSchema,
} from "@agb-finance/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import { generateTransactions } from "../subscriptions/service";
import { payInvoice, undoInvoicePayment } from "./invoices";
import {
  createCreditCard,
  deleteCreditCard,
  getInvoice,
  updateCreditCard,
} from "./service";

const paramsSchema = z.object({ id: creditCardIdSchema });
const invoiceParamsSchema = paramsSchema.extend({
  month: referenceMonthSchema,
});
const paymentParamsSchema = invoiceParamsSchema.extend({
  paymentId: invoicePaymentIdSchema,
});

export const creditCardRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.get("/credit-cards", async ({ userId }): Promise<CreditCard[]> => {
    const cards = await db.creditCard.findMany({
      where: { userId },
      include: { _count: { select: { transactions: true } } },
      // O último acessado vem primeiro.
      orderBy: { lastAccessedAt: "desc" },
    });
    return cards.map((card) => ({
      id: card.id,
      name: card.name,
      institution: card.institution,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      hasTransactions: card._count.transactions > 0,
    }));
  });

  app.post("/credit-cards", async ({ userId, body }, reply) => {
    const data = creditCardFormSchema.parse(body);
    const { id } = await createCreditCard(db, userId, data);
    // As assinaturas ligadas ao cartão passam a seguir a fatura aberta dele.
    await generateTransactions(db, userId);
    return reply.code(201).send({ id });
  });

  app.put("/credit-cards/:id", async ({ userId, params, body }, reply) => {
    const { id } = paramsSchema.parse(params);
    const data = creditCardFormSchema.parse(body);
    await updateCreditCard(db, userId, id, data);
    return reply.code(204).send();
  });

  app.delete("/credit-cards/:id", async ({ userId, params }, reply) => {
    const { id } = paramsSchema.parse(params);
    await deleteCreditCard(db, userId, id);
    return reply.code(204).send();
  });

  app.get("/credit-cards/:id/invoices/:month", async ({ userId, params }) => {
    const { id, month } = invoiceParamsSchema.parse(params);
    return getInvoice(db, userId, id, month);
  });

  app.post(
    "/credit-cards/:id/invoices/:month/payments",
    async ({ userId, params, body }, reply) => {
      const { id, month } = invoiceParamsSchema.parse(params);
      const data = invoicePaymentFormSchema.parse(body);
      const paymentId = await payInvoice(db, userId, id, month, data);
      return reply.code(201).send({ id: paymentId });
    },
  );

  app.delete(
    "/credit-cards/:id/invoices/:month/payments/:paymentId",
    async ({ userId, params }, reply) => {
      const { id, month, paymentId } = paymentParamsSchema.parse(params);
      await undoInvoicePayment(db, userId, id, month, paymentId);
      return reply.code(204).send();
    },
  );
};
