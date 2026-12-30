import {
  getSettledOn,
  transactionBodySchema,
  transactionIdSchema,
} from "@finance-ai/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import { HttpError } from "../../lib/errors";
import { serializeTransaction } from "./serialize";

const paramsSchema = z.object({ id: transactionIdSchema });

export const transactionRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  const getEditableTransaction = async (id: string, userId: string) => {
    const transaction = await db.transaction.findFirst({
      where: { id, userId },
    });
    if (!transaction) throw new HttpError(404, "Transação não encontrada");
    // Uma mudança aqui deixaria a fatura e as outras parcelas inconsistentes.
    if (transaction.creditCardId) {
      throw new HttpError(
        409,
        "Itens do cartão só podem ser alterados nas telas de Cartões e Assinaturas.",
      );
    }
    return transaction;
  };

  app.get("/transactions", async ({ userId }) => {
    const transactions = await db.transaction.findMany({
      where: { userId },
      orderBy: { date: "desc" },
    });
    return transactions.map(serializeTransaction);
  });

  app.post("/transactions", async (request, reply) => {
    const { isSettled, ...data } = transactionBodySchema.parse(request.body);
    const transaction = await db.transaction.create({
      data: {
        ...data,
        settledOn: isSettled ? getSettledOn(data.date, null) : null,
        userId: request.userId,
      },
    });
    return reply.code(201).send(serializeTransaction(transaction));
  });

  app.put("/transactions/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const { isSettled, ...data } = transactionBodySchema.parse(request.body);
    const { settledOn } = await getEditableTransaction(id, request.userId);
    await db.transaction.update({
      where: { id },
      data: {
        ...data,
        // Uma transação já paga ou recebida continua assim.
        settledOn:
          isSettled || settledOn ? getSettledOn(data.date, settledOn) : null,
      },
    });
    return reply.code(204).send();
  });

  app.post("/transactions/:id/settle", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const { date, settledOn } = await getEditableTransaction(
      id,
      request.userId,
    );
    await db.transaction.update({
      where: { id },
      data: { settledOn: getSettledOn(date, settledOn) },
    });
    return reply.code(204).send();
  });

  app.delete("/transactions/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    await getEditableTransaction(id, request.userId);
    await db.transaction.delete({ where: { id } });
    return reply.code(204).send();
  });
};
