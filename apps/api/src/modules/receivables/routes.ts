import {
  receivableDepositSchema,
  receivableFormSchema,
  receivableIdSchema,
  receivablePaymentSchema,
  receivablePersonIdSchema,
  transactionIdSchema,
} from "@agb-finance/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import { findReceivables, getReceivable } from "./records";
import {
  createReceivable,
  deleteReceivable,
  depositPaid,
  getLinkableExpenses,
  markAsPaid,
  removePerson,
  undoDeposit,
  unmarkAsPaid,
  updateReceivable,
} from "./service";

const paramsSchema = z.object({ id: receivableIdSchema });
const personParamsSchema = paramsSchema.extend({
  personId: receivablePersonIdSchema,
});
const depositParamsSchema = paramsSchema.extend({
  depositId: transactionIdSchema,
});

export const receivableRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.get("/receivables", ({ userId }) => findReceivables(db, { userId }));

  app.get("/receivables/expenses", ({ userId }) =>
    getLinkableExpenses(db, userId),
  );

  app.get("/receivables/:id", ({ userId, params }) => {
    const { id } = paramsSchema.parse(params);
    return getReceivable(db, userId, id);
  });

  app.post("/receivables", async ({ userId, body }, reply) => {
    const form = receivableFormSchema.parse(body);
    const id = await createReceivable(db, userId, form);
    return reply.code(201).send({ id });
  });

  app.put("/receivables/:id", async ({ userId, params, body }, reply) => {
    const { id } = paramsSchema.parse(params);
    const form = receivableFormSchema.parse(body);
    await updateReceivable(db, userId, id, form);
    return reply.code(204).send();
  });

  app.delete("/receivables/:id", async ({ userId, params }, reply) => {
    const { id } = paramsSchema.parse(params);
    await deleteReceivable(db, userId, id);
    return reply.code(204).send();
  });

  app.delete(
    "/receivables/:id/people/:personId",
    async ({ userId, params }, reply) => {
      const { id, personId } = personParamsSchema.parse(params);
      await removePerson(db, userId, id, personId);
      return reply.code(204).send();
    },
  );

  app.post(
    "/receivables/:id/people/:personId/payment",
    async ({ userId, params, body }, reply) => {
      const { id, personId } = personParamsSchema.parse(params);
      const payment = receivablePaymentSchema.parse(body);
      await markAsPaid(db, userId, id, personId, payment);
      return reply.code(204).send();
    },
  );

  app.delete(
    "/receivables/:id/people/:personId/payment",
    async ({ userId, params }, reply) => {
      const { id, personId } = personParamsSchema.parse(params);
      await unmarkAsPaid(db, userId, id, personId);
      return reply.code(204).send();
    },
  );

  app.post(
    "/receivables/:id/deposits",
    async ({ userId, params, body }, reply) => {
      const { id } = paramsSchema.parse(params);
      const { mode } = receivableDepositSchema.parse(body);
      await depositPaid(db, userId, id, mode);
      return reply.code(204).send();
    },
  );

  app.delete(
    "/receivables/:id/deposits/:depositId",
    async ({ userId, params }, reply) => {
      const { id, depositId } = depositParamsSchema.parse(params);
      await undoDeposit(db, userId, id, depositId);
      return reply.code(204).send();
    },
  );
};
