import {
  type Receivable,
  type ReceivableExpense,
  ReceivableExpenseType,
  type ReceivableForm,
  summarizeReceivable,
} from "@finance-ai/shared";
import type { Prisma } from "@prisma/client";
import { sumAmounts } from "../../lib/amounts";
import { HttpError } from "../../lib/errors";

type Db = Prisma.TransactionClient;

export const purchaseInclude = {
  transactions: { orderBy: { installment: "asc" } },
} satisfies Prisma.PurchaseInclude;

const receivableInclude = {
  people: { orderBy: { position: "asc" } },
  transaction: true,
  purchase: { include: purchaseInclude },
} satisfies Prisma.ReceivableInclude;

type ReceivableRecord = Prisma.ReceivableGetPayload<{
  include: typeof receivableInclude;
}>;

export const toTransactionExpense = (
  transaction: Prisma.TransactionGetPayload<object>,
): ReceivableExpense => ({
  type: ReceivableExpenseType.TRANSACTION,
  id: transaction.id,
  name: transaction.name,
  amount: transaction.amount.toNumber(),
  category: transaction.category,
  date: transaction.date.toISOString(),
  installments: 1,
});

export const toPurchaseExpense = ({
  id,
  transactions,
}: Prisma.PurchaseGetPayload<{
  include: typeof purchaseInclude;
}>): ReceivableExpense => ({
  type: ReceivableExpenseType.PURCHASE,
  id,
  // Uma compra sem parcelas é sempre excluída.
  name: transactions[0]!.name,
  amount: sumAmounts(transactions).toNumber(),
  category: transactions[0]!.category,
  date: transactions[0]!.date.toISOString(),
  installments: transactions.length,
});

export const toReceivable = ({
  transaction,
  purchase,
  ...receivable
}: ReceivableRecord): Receivable => {
  let expense: ReceivableExpense | null = null;
  if (transaction) expense = toTransactionExpense(transaction);
  else if (purchase) expense = toPurchaseExpense(purchase);

  const people = receivable.people.map(
    ({ id, name, amount, paidOn, depositId }) => ({
      id,
      name,
      amount: amount.toNumber(),
      paidOn,
      depositId,
    }),
  );
  return {
    id: receivable.id,
    name: receivable.name,
    myName: receivable.myName,
    split: receivable.split,
    includesMe: receivable.includesMe,
    expense,
    ...summarizeReceivable(
      expense?.amount ?? receivable.totalAmount!.toNumber(),
      people,
    ),
    people,
  };
};

export const findReceivables = async (
  db: Db,
  where: Prisma.ReceivableWhereInput,
) =>
  (
    await db.receivable.findMany({
      where,
      include: receivableInclude,
      orderBy: { createdAt: "desc" },
    })
  ).map(toReceivable);

export const getReceivable = async (db: Db, userId: string, id: string) => {
  const [receivable] = await findReceivables(db, { id, userId });
  if (!receivable) throw new HttpError(404, "Conta não encontrada");
  return receivable;
};

/** Segura a conta até o fim da transação e devolve o estado atual dela. */
export const lockReceivable = async (tx: Db, userId: string, id: string) => {
  await tx.$queryRaw`SELECT "id" FROM "Receivable" WHERE "id" = ${id} FOR UPDATE`;
  return getReceivable(tx, userId, id);
};

/**
 * Segura a despesa, para o valor dela não mudar enquanto a conta é criada, nem
 * uma conta ser criada enquanto o valor muda.
 */
export const lockExpense = (
  tx: Db,
  { type, id }: NonNullable<ReceivableForm["expense"]>,
) =>
  type === ReceivableExpenseType.TRANSACTION
    ? tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${id} FOR UPDATE`
    : tx.$queryRaw`SELECT "id" FROM "Purchase" WHERE "id" = ${id} FOR UPDATE`;
