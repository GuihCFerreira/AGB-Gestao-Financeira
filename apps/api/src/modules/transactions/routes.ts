import {
  getSettledOn,
  receivableUpdateQuerySchema,
  ReceivableExpenseType,
  transactionBodySchema,
  transactionIdSchema,
  TransactionType,
} from "@finance-ai/shared";
import type { Prisma } from "@prisma/client";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import { HttpError } from "../../lib/errors";
import { assertCategory } from "../categories/service";
import {
  assertExpenseIsNotLinked,
  changeExpense,
} from "../receivables/linked-expense";
import { serializeTransaction, transactionInclude } from "./serialize";

const paramsSchema = z.object({ id: transactionIdSchema });

const getEditableTransaction = async (
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) => {
  const transaction = await db.transaction.findFirst({
    where: { id, userId },
    include: transactionInclude,
  });
  if (!transaction) throw new HttpError(404, "Transação não encontrada");
  // Uma mudança aqui deixaria a fatura e as outras parcelas inconsistentes.
  if (transaction.creditCardId) {
    throw new HttpError(
      409,
      "Itens do cartão só podem ser alterados nas telas de Cartões e Assinaturas.",
    );
  }
  if (transaction.reimbursedPeople.length > 0) {
    throw new HttpError(
      409,
      "Reembolsos de uma conta a receber só podem ser alterados na tela A receber.",
    );
  }
  return transaction;
};

export const transactionRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.get("/transactions", async ({ userId }) => {
    const transactions = await db.transaction.findMany({
      where: { userId },
      include: transactionInclude,
      orderBy: { date: "desc" },
    });
    return transactions.map(serializeTransaction);
  });

  app.post("/transactions", async (request, reply) => {
    const { isSettled, ...data } = transactionBodySchema.parse(request.body);
    await assertCategory(db, request.userId, data.categoryId, data.type);
    const transaction = await db.transaction.create({
      data: {
        ...data,
        settledOn: getSettledOn({ ...data, isSettled }),
        userId: request.userId,
      },
      include: transactionInclude,
    });
    return reply.code(201).send(serializeTransaction(transaction));
  });

  app.put("/transactions/:id", async (request, reply) => {
    const { userId } = request;
    const { id } = paramsSchema.parse(request.params);
    const { receivableUpdate } = receivableUpdateQuerySchema.parse(
      request.query,
    );
    const { isSettled, ...data } = transactionBodySchema.parse(request.body);
    await db.$transaction(async (tx) => {
      const previous = await getEditableTransaction(tx, id, userId);
      await assertCategory(tx, userId, data.categoryId, data.type);
      const link = { type: ReceivableExpenseType.TRANSACTION, id };
      if (data.type !== TransactionType.EXPENSE) {
        await assertExpenseIsNotLinked(tx, link);
      }
      // Uma despesa já paga continua assim. Os outros tipos nunca são marcados,
      // então ao virar despesa vale o que veio na requisição.
      const previousSettledOn =
        previous.type === TransactionType.EXPENSE ? previous.settledOn : null;
      await changeExpense(tx, userId, link, receivableUpdate, () =>
        tx.transaction.update({
          where: { id },
          data: {
            ...data,
            settledOn: getSettledOn({ ...data, isSettled }, previousSettledOn),
          },
        }),
      );
    });
    return reply.code(204).send();
  });

  app.post("/transactions/:id/settle", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const transaction = await getEditableTransaction(db, id, request.userId);
    await db.transaction.update({
      where: { id },
      data: {
        settledOn: getSettledOn(
          { ...transaction, isSettled: true },
          transaction.settledOn,
        ),
      },
    });
    return reply.code(204).send();
  });

  app.delete("/transactions/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    await db.$transaction(async (tx) => {
      await getEditableTransaction(tx, id, request.userId);
      const link = { type: ReceivableExpenseType.TRANSACTION, id };
      await assertExpenseIsNotLinked(tx, link);
      await tx.transaction.delete({ where: { id } });
    });
    return reply.code(204).send();
  });
};
