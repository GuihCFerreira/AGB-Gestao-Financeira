import {
  movePiggyBankSchema,
  piggyBankEntryFormSchema,
  piggyBankFormSchema,
  piggyBankIdSchema,
  transactionIdSchema,
} from "@agb-finance/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import {
  createPiggyBank,
  deletePiggyBank,
  depositInPiggyBank,
  getPiggyBankDetails,
  getPiggyBanks,
  getPiggyBankSummary,
  moveInvestment,
  setPiggyBankArchived,
  updatePiggyBank,
  withdrawFromPiggyBank,
} from "./service";

const paramsSchema = z.object({ id: piggyBankIdSchema });
const transactionParamsSchema = z.object({ id: transactionIdSchema });

export const piggyBankRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  context,
) => {
  const { db } = context;
  app.get("/piggy-banks", ({ userId }) => getPiggyBanks(db, userId));

  app.get("/piggy-banks/summary", ({ userId }) =>
    getPiggyBankSummary(db, userId),
  );

  app.get("/piggy-banks/:id", ({ userId, params }) =>
    getPiggyBankDetails(context, userId, paramsSchema.parse(params).id),
  );

  app.post("/piggy-banks", async ({ userId, body }, reply) => {
    const data = piggyBankFormSchema.parse(body);
    const { id } = await createPiggyBank(db, userId, data);
    return reply.code(201).send({ id });
  });

  app.put("/piggy-banks/:id", async ({ userId, params, body }, reply) => {
    const { id } = paramsSchema.parse(params);
    const data = piggyBankFormSchema.parse(body);
    await updatePiggyBank(db, userId, id, data);
    return reply.code(204).send();
  });

  app.delete("/piggy-banks/:id", async ({ userId, params }, reply) => {
    const { id } = paramsSchema.parse(params);
    await deletePiggyBank(db, userId, id);
    return reply.code(204).send();
  });

  app.post("/piggy-banks/:id/archive", async ({ userId, params }, reply) => {
    const { id } = paramsSchema.parse(params);
    await setPiggyBankArchived(db, userId, id, true);
    return reply.code(204).send();
  });

  app.post("/piggy-banks/:id/unarchive", async ({ userId, params }, reply) => {
    const { id } = paramsSchema.parse(params);
    await setPiggyBankArchived(db, userId, id, false);
    return reply.code(204).send();
  });

  app.post(
    "/piggy-banks/:id/deposits",
    async ({ userId, params, body }, reply) => {
      const { id: piggyBankId } = paramsSchema.parse(params);
      const entry = piggyBankEntryFormSchema.parse(body);
      const { id } = await depositInPiggyBank(db, userId, piggyBankId, entry);
      return reply.code(201).send({ id });
    },
  );

  app.post(
    "/piggy-banks/:id/withdrawals",
    async ({ userId, params, body }, reply) => {
      const { id: piggyBankId } = paramsSchema.parse(params);
      const entry = piggyBankEntryFormSchema.parse(body);
      const { id } = await withdrawFromPiggyBank(
        db,
        userId,
        piggyBankId,
        entry,
      );
      return reply.code(201).send({ id });
    },
  );

  app.put(
    "/transactions/:id/piggy-bank",
    async ({ userId, params, body }, reply) => {
      const { id } = transactionParamsSchema.parse(params);
      const { piggyBankId } = movePiggyBankSchema.parse(body);
      await moveInvestment(db, userId, id, piggyBankId);
      return reply.code(204).send();
    },
  );
};
