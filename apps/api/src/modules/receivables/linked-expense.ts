import {
  distributeAmount,
  isRoundingLeftover,
  type Receivable,
  type ReceivableForm,
  type ReceivableImpact,
  type ReceivableImpactOption,
  ReceivableExpenseType,
  ReceivableSplit,
  ReceivableUpdate,
  splitReceivable,
  sumMoney,
  toCents,
} from "@agb-finance/shared";
import type { Prisma, PrismaClient } from "@prisma/client";
import { HttpError } from "../../lib/errors";
import { findReceivables, lockExpense, lockReceivable } from "./records";

type ExpenseLink = NonNullable<ReceivableForm["expense"]>;

const getLinkWhere = ({
  type,
  id,
}: ExpenseLink): Prisma.ReceivableWhereInput =>
  type === ReceivableExpenseType.TRANSACTION
    ? { transactionId: id }
    : { purchaseId: id };

const getImpact = (
  { id, name, split, includesMe, people, total, myShare }: Receivable,
  newTotal: number,
): ReceivableImpact => {
  const pending = people.filter(({ paidOn }) => !paidOn);
  const paidAmounts = people
    .filter(({ paidOn }) => paidOn)
    .map(({ amount }) => amount);

  const getOption = (
    optionSplit: ReceivableSplit,
    amounts: number[],
  ): ReceivableImpactOption => {
    const result = splitReceivable({
      total: newTotal,
      split: optionSplit,
      includesMe,
      amounts,
      paidAmounts,
    });
    const hasEmptyAmount = result.amounts.some((amount) => amount <= 0);
    return {
      myShare: result.myShare,
      error:
        result.error ??
        (hasEmptyAmount
          ? "O novo total é baixo demais para dividir entre quem falta pagar."
          : null),
      people: pending.map((person, index) => ({
        id: person.id,
        name: person.name,
        previousAmount: person.amount,
        amount: result.amounts[index]!,
      })),
    };
  };

  const amounts = pending.map(({ amount }) => amount);
  // Na manual, cada um continua devendo a mesma proporção do total. Se a conta é
  // só dos outros, quem falta pagar cobre o que resta.
  const coversTotal = !includesMe && isRoundingLeftover(myShare, people.length);
  const newBase = coversTotal ? newTotal - sumMoney(paidAmounts) : newTotal;
  const previousBase = coversTotal ? sumMoney(amounts) : total;
  const proportionalAmounts = amounts.map((amount) => {
    const cents = (toCents(amount) * toCents(newBase)) / toCents(previousBase);
    // Para cima quando não há uma parte minha para absorver a diferença.
    return (
      (coversTotal ? Math.ceil(cents) : Math.max(1, Math.round(cents))) / 100
    );
  });
  const recalculate = getOption(split, proportionalAmounts);
  return {
    id,
    name,
    previousTotal: total,
    total: newTotal,
    previousMyShare: myShare,
    recalculate:
      pending.length > 0
        ? recalculate
        : {
            ...recalculate,
            error: "Todos já pagaram, então não há valores para recalcular.",
          },
    keep: getOption(ReceivableSplit.MANUAL, amounts),
  };
};

/**
 * Muda uma despesa que pode estar em uma conta a receber. Se o total mudar, a
 * conta segue a escolha recebida. Sem escolha, nada é salvo, e o erro leva o
 * efeito de cada opção para o usuário decidir.
 */
export const changeExpense = async (
  tx: Prisma.TransactionClient,
  userId: string,
  link: ExpenseLink,
  receivableUpdate: ReceivableUpdate | undefined,
  change: () => Promise<unknown>,
) => {
  await lockExpense(tx, link);
  const [linked] = await findReceivables(tx, { userId, ...getLinkWhere(link) });
  if (!linked) {
    await change();
    return;
  }

  const receivable = await lockReceivable(tx, userId, linked.id);
  await change();
  const newTotal = (await lockReceivable(tx, userId, linked.id)).total;
  if (newTotal === receivable.total) return;

  const impact = getImpact(receivable, newTotal);
  if (!receivableUpdate) {
    throw new HttpError(
      409,
      `A despesa está na conta a receber "${receivable.name}". Escolha o que fazer com ela.`,
      { receivableImpact: impact },
    );
  }
  const option =
    receivableUpdate === ReceivableUpdate.RECALCULATE
      ? impact.recalculate
      : impact.keep;
  if (option.error) throw new HttpError(409, option.error);
  for (const { id, amount } of option.people) {
    await tx.receivablePerson.update({ where: { id }, data: { amount } });
  }
};

/** Impede que uma despesa saia do ar enquanto uma conta depende dela. */
export const assertExpenseIsNotLinked = async (
  tx: Prisma.TransactionClient,
  link: ExpenseLink,
) => {
  await lockExpense(tx, link);
  const receivable = await tx.receivable.findFirst({
    where: getLinkWhere(link),
  });
  if (receivable) {
    throw new HttpError(
      409,
      `A despesa está na conta a receber "${receivable.name}". Exclua essa conta antes.`,
    );
  }
};

/**
 * Minha parte das despesas vinculadas, por transação. Na compra parcelada, ela
 * se reparte entre as parcelas, na proporção do valor de cada uma.
 */
export const getMyShares = async (db: PrismaClient, userId: string) => {
  const receivables = await db.receivable.findMany({
    where: {
      userId,
      OR: [{ transactionId: { not: null } }, { purchaseId: { not: null } }],
    },
    include: {
      people: true,
      transaction: true,
      purchase: {
        include: { transactions: { orderBy: { installment: "asc" } } },
      },
    },
  });
  return new Map(
    receivables.flatMap(({ people, transaction, purchase }) => {
      const transactions = transaction ? [transaction] : purchase!.transactions;
      const amounts = transactions.map(({ amount }) => amount.toNumber());
      const { myShare } = splitReceivable({
        total: amounts.reduce((sum, amount) => sum + amount, 0),
        split: ReceivableSplit.MANUAL,
        amounts: people.map(({ amount }) => amount.toNumber()),
      });
      return distributeAmount(myShare, amounts).map(
        (amount, index): [string, number] => [transactions[index]!.id, amount],
      );
    }),
  );
};
