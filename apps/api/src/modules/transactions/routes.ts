import {
  getSettledOn,
  getToday,
  receivableUpdateQuerySchema,
  ReceivableExpenseType,
  toDateString,
  type TransactionBody,
  transactionBodySchema,
  transactionIdSchema,
  TransactionType,
} from "@agb-finance/shared";
import type { Prisma } from "@prisma/client";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import { HttpError } from "../../lib/errors";
import { assertCategory } from "../categories/service";
import { changePiggyBankTransaction } from "../piggy-banks/service";
import {
  assertExpenseIsNotLinked,
  changeExpense,
} from "../receivables/linked-expense";
import { lockExpense } from "../receivables/records";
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

/** Um saque continua sempre ligado ao cofrinho, com o tipo e o nome dele. */
const getWithdrawalData = (
  data: Omit<TransactionBody, "isSettled">,
  { name, piggyBankId }: { name: string; piggyBankId: string | null },
) => {
  if (data.type !== TransactionType.DEPOSIT) {
    throw new HttpError(409, "O tipo de um saque de cofrinho não pode mudar.");
  }
  if (toDateString(data.date) > getToday()) {
    throw new HttpError(409, "Um saque não pode ter data futura.");
  }
  return { ...data, name, piggyBankId };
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
    const transaction = await db.$transaction((tx) =>
      changePiggyBankTransaction(
        tx,
        request.userId,
        { from: null, to: data.piggyBankId },
        () =>
          tx.transaction.create({
            data: {
              ...data,
              settledOn: getSettledOn({ ...data, isSettled }),
              userId: request.userId,
            },
            include: transactionInclude,
          }),
      ),
    );
    return reply.code(201).send(serializeTransaction(transaction));
  });

  app.put("/transactions/:id", async (request, reply) => {
    const { userId } = request;
    const { id } = paramsSchema.parse(request.params);
    const { receivableUpdate } = receivableUpdateQuerySchema.parse(
      request.query,
    );
    const { isSettled, ...body } = transactionBodySchema.parse(request.body);
    await db.$transaction(async (tx) => {
      const link = { type: ReceivableExpenseType.TRANSACTION, id };
      await lockExpense(tx, link);
      const previous = await getEditableTransaction(tx, id, userId);
      const isWithdrawal =
        previous.type === TransactionType.DEPOSIT && previous.piggyBankId;
      const data = isWithdrawal ? getWithdrawalData(body, previous) : body;
      await assertCategory(tx, userId, data.categoryId, data.type);
      if (data.type !== TransactionType.EXPENSE) {
        await assertExpenseIsNotLinked(tx, link);
      }
      // Uma despesa já paga continua assim. Os outros tipos nunca são marcados,
      // então ao virar despesa vale o que veio na requisição.
      const previousSettledOn =
        previous.type === TransactionType.EXPENSE ? previous.settledOn : null;
      await changeExpense(tx, userId, link, receivableUpdate, () =>
        changePiggyBankTransaction(
          tx,
          userId,
          { from: previous.piggyBankId, to: data.piggyBankId },
          () =>
            tx.transaction.update({
              where: { id },
              data: {
                ...data,
                settledOn: getSettledOn(
                  { ...data, isSettled },
                  previousSettledOn,
                ),
              },
            }),
        ),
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
      const link = { type: ReceivableExpenseType.TRANSACTION, id };
      const { userId } = request;
      await lockExpense(tx, link);
      const { piggyBankId } = await getEditableTransaction(tx, id, userId);
      await assertExpenseIsNotLinked(tx, link);
      await changePiggyBankTransaction(
        tx,
        userId,
        { from: piggyBankId, to: null },
        () => tx.transaction.delete({ where: { id } }),
      );
    });
    return reply.code(204).send();
  });
};
