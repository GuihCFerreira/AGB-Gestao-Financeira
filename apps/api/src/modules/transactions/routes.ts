import { transactionBodySchema, transactionIdSchema } from "@finance-ai/shared";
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
  app.get("/transactions", async ({ userId }) => {
    const transactions = await db.transaction.findMany({
      where: { userId },
      orderBy: { date: "desc" },
    });
    return transactions.map(serializeTransaction);
  });

  app.post("/transactions", async (request, reply) => {
    const data = transactionBodySchema.parse(request.body);
    const transaction = await db.transaction.create({
      data: { ...data, userId: request.userId },
    });
    return reply.code(201).send(serializeTransaction(transaction));
  });

  // Uma mudança aqui deixaria a fatura e as outras parcelas inconsistentes.
  const assertNotOnCreditCard = async (id: string, userId: string) => {
    const count = await db.transaction.count({
      where: { id, userId, creditCardId: { not: null } },
    });
    if (count > 0) {
      throw new HttpError(
        409,
        "Itens do cartão só podem ser alterados nas telas de Cartões e Assinaturas.",
      );
    }
  };

  // updateMany e deleteMany permitem filtrar por userId junto com o id.
  app.put("/transactions/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const data = transactionBodySchema.parse(request.body);
    await assertNotOnCreditCard(id, request.userId);
    const { count } = await db.transaction.updateMany({
      where: { id, userId: request.userId },
      data,
    });
    if (count === 0) throw new HttpError(404, "Transação não encontrada");
    return reply.code(204).send();
  });

  app.delete("/transactions/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    await assertNotOnCreditCard(id, request.userId);
    const { count } = await db.transaction.deleteMany({
      where: { id, userId: request.userId },
    });
    if (count === 0) throw new HttpError(404, "Transação não encontrada");
    return reply.code(204).send();
  });
};
