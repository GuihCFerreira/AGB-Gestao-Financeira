import {
  CategoryRole,
  type Receivable,
  isRoundingLeftover,
  ReceivableDepositMode,
  type ReceivableExpense,
  ReceivableExpenseType,
  type ReceivableForm,
  type ReceivablePayment,
  ReceivableSplit,
  splitReceivable,
  startOfDay,
  TransactionPaymentMethod,
  TransactionType,
} from "@agb-finance/shared";
import { Prisma, type PrismaClient } from "@prisma/client";
import { HttpError } from "../../lib/errors";
import {
  lockExpense,
  lockReceivable,
  purchaseInclude,
  toPurchaseExpense,
  toTransactionExpense,
} from "./records";

type Tx = Prisma.TransactionClient;
type Person = Receivable["people"][number];

const linkableTransactionWhere = {
  type: TransactionType.EXPENSE,
  // As parcelas entram pela compra inteira.
  purchaseId: null,
} satisfies Prisma.TransactionWhereInput;

/** Despesas que ainda não estão em nenhuma conta, da mais recente à mais antiga. */
export const getLinkableExpenses = async (
  db: PrismaClient,
  userId: string,
): Promise<ReceivableExpense[]> => {
  const [transactions, purchases] = await Promise.all([
    db.transaction.findMany({
      where: { ...linkableTransactionWhere, userId, receivable: null },
    }),
    db.purchase.findMany({
      where: { userId, receivable: null },
      include: purchaseInclude,
    }),
  ]);
  return [
    ...transactions.map(toTransactionExpense),
    ...purchases.map(toPurchaseExpense),
  ].sort((a, b) => b.date.localeCompare(a.date));
};

const getExpenseTotal = async (
  tx: Tx,
  userId: string,
  expense: NonNullable<ReceivableForm["expense"]>,
) => {
  await lockExpense(tx, expense);
  const { id } = expense;
  if (expense.type === ReceivableExpenseType.TRANSACTION) {
    const transaction = await tx.transaction.findFirst({
      where: { ...linkableTransactionWhere, id, userId },
    });
    if (transaction) return toTransactionExpense(transaction).amount;
  } else {
    const purchase = await tx.purchase.findFirst({
      where: { id, userId },
      include: purchaseInclude,
    });
    if (purchase) return toPurchaseExpense(purchase).amount;
  }
  throw new HttpError(404, "Despesa não encontrada");
};

/** Confere a divisão e devolve o que gravar na conta e em cada pendente. */
const resolveForm = async (
  tx: Tx,
  userId: string,
  form: ReceivableForm,
  paid: Person[] = [],
) => {
  const { name, myName, totalAmount, expense, split, includesMe, people } =
    form;
  if (people.length + paid.length === 0) {
    throw new HttpError(409, "Inclua pelo menos uma pessoa além de você.");
  }
  if (split === ReceivableSplit.EQUAL && paid.length > 0) {
    throw new HttpError(
      409,
      "Alguém já pagou, então os valores só mudam no modo manual.",
    );
  }
  const result = splitReceivable({
    total: expense ? await getExpenseTotal(tx, userId, expense) : totalAmount!,
    split,
    includesMe,
    // O formulário garante os valores na manual, e a igual os ignora.
    amounts: people.map(({ amount }) => amount ?? 0),
    paidAmounts: paid.map(({ amount }) => amount),
  });
  if (result.error) throw new HttpError(409, result.error);
  // Depois que alguém paga, o que sobrar fica comigo de qualquer forma.
  if (
    !includesMe &&
    paid.length === 0 &&
    !isRoundingLeftover(result.myShare, people.length)
  ) {
    throw new HttpError(
      409,
      "Sem a sua parte, os valores dos outros precisam fechar o total.",
    );
  }

  const isPurchase = expense?.type === ReceivableExpenseType.PURCHASE;
  return {
    data: {
      name,
      myName,
      split,
      includesMe,
      totalAmount: expense ? null : totalAmount,
      transactionId: expense && !isPurchase ? expense.id : null,
      purchaseId: isPurchase ? expense.id : null,
    },
    amounts: result.amounts,
  };
};

/** O banco garante que cada despesa está em uma só conta. */
const rejectLinkedExpense = (error: unknown): never => {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new HttpError(409, "Essa despesa já está em outra conta a receber.");
  }
  throw error;
};

export const createReceivable = (
  db: PrismaClient,
  userId: string,
  form: ReceivableForm,
) =>
  db
    .$transaction(async (tx) => {
      const { data, amounts } = await resolveForm(tx, userId, form);
      const { id } = await tx.receivable.create({
        data: {
          ...data,
          userId,
          people: {
            create: form.people.map(({ name }, position) => ({
              name,
              position,
              amount: amounts[position]!,
            })),
          },
        },
      });
      return id;
    })
    .catch(rejectLinkedExpense);

export const updateReceivable = (
  db: PrismaClient,
  userId: string,
  id: string,
  form: ReceivableForm,
) =>
  db
    .$transaction(async (tx) => {
      // Na mesma ordem de quem muda a despesa, para um não travar o outro.
      if (form.expense) await lockExpense(tx, form.expense);
      const receivable = await lockReceivable(tx, userId, id);
      const paid = receivable.people.filter(({ paidOn }) => paidOn);
      const pending = receivable.people.filter(({ paidOn }) => !paidOn);
      const pendingById = new Map(pending.map((person) => [person.id, person]));
      const sentIds = form.people.flatMap(({ id }) => id ?? []);
      if (
        new Set(sentIds).size !== sentIds.length ||
        sentIds.some((personId) => !pendingById.has(personId))
      ) {
        throw new HttpError(
          409,
          "Alguém já pagou ou saiu da conta. Atualize a página e tente de novo.",
        );
      }

      const { data, amounts } = await resolveForm(tx, userId, form, paid);
      // Com alguém pago, a edição é sempre manual. Se ela não mexeu na divisão,
      // a conta continua igual para um recálculo futuro.
      const keepsSplit =
        paid.length > 0 &&
        form.people.length === pending.length &&
        form.people.every(
          ({ id, amount }) => id && pendingById.get(id)?.amount === amount,
        );
      await tx.receivable.update({
        where: { id },
        data: {
          ...data,
          split: keepsSplit ? receivable.split : data.split,
          includesMe: paid.length > 0 ? receivable.includesMe : data.includesMe,
        },
      });
      await tx.receivablePerson.deleteMany({
        where: { receivableId: id, paidOn: null, id: { notIn: sentIds } },
      });
      // Os novos vão para o fim, depois de quem já estava na conta.
      const { _max } = await tx.receivablePerson.aggregate({
        where: { receivableId: id },
        _max: { position: true },
      });
      const nextPosition = (_max.position ?? -1) + 1;
      for (const [index, person] of form.people.entries()) {
        const values = { name: person.name, amount: amounts[index]! };
        if (person.id) {
          await tx.receivablePerson.update({
            where: { id: person.id },
            data: values,
          });
        } else {
          await tx.receivablePerson.create({
            data: {
              ...values,
              receivableId: id,
              position: nextPosition + index,
            },
          });
        }
      }
    })
    .catch(rejectLinkedExpense);

export const deleteReceivable = (
  db: PrismaClient,
  userId: string,
  id: string,
) =>
  db.$transaction(async (tx) => {
    const { people } = await lockReceivable(tx, userId, id);
    if (people.some(({ depositId }) => depositId)) {
      throw new HttpError(
        409,
        "A conta tem valores lançados. Desfaça os depósitos antes de excluir.",
      );
    }
    await tx.receivable.delete({ where: { id } });
  });

const getPerson = ({ people }: Receivable, personId: string) => {
  const person = people.find(({ id }) => id === personId);
  if (!person) throw new HttpError(404, "Pessoa não encontrada");
  return person;
};

/** Tira uma pessoa pendente. O valor dela volta para a minha parte. */
export const removePerson = (
  db: PrismaClient,
  userId: string,
  id: string,
  personId: string,
) =>
  db.$transaction(async (tx) => {
    const receivable = await lockReceivable(tx, userId, id);
    if (getPerson(receivable, personId).paidOn) {
      throw new HttpError(409, "Só dá para remover quem ainda não pagou.");
    }
    if (receivable.people.length === 1) {
      throw new HttpError(
        409,
        "A conta precisa de pelo menos uma pessoa. Se ninguém mais deve, exclua a conta.",
      );
    }
    await tx.receivablePerson.delete({ where: { id: personId } });
    // Os outros valores não mudam, então a divisão deixa de ser igual.
    await tx.receivable.update({
      where: { id },
      data: { split: ReceivableSplit.MANUAL },
    });
  });

/** Cria o depósito das pessoas e as liga a ele. */
const createDeposit = async (
  tx: Tx,
  userId: string,
  name: string,
  people: Person[],
) => {
  // No depósito único, vale a data do pagamento mais recente.
  const date = people
    .map(({ paidOn }) => paidOn!)
    .sort()
    .at(-1)!;
  const category = await tx.category.findUniqueOrThrow({
    where: { userId_role: { userId, role: CategoryRole.REIMBURSEMENT } },
  });
  const { id } = await tx.transaction.create({
    data: {
      userId,
      name,
      type: TransactionType.DEPOSIT,
      categoryId: category.id,
      paymentMethod: TransactionPaymentMethod.PIX,
      amount: people.reduce(
        (sum, { amount }) => sum.add(amount),
        new Prisma.Decimal(0),
      ),
      date: startOfDay(date),
      settledOn: date,
    },
  });
  await tx.receivablePerson.updateMany({
    where: { id: { in: people.map((person) => person.id) } },
    data: { depositId: id },
  });
};

const getPersonDepositName = (receivable: Receivable, person: Person) =>
  `Reembolso de ${person.name}: ${receivable.name}`;

export const markAsPaid = (
  db: PrismaClient,
  userId: string,
  id: string,
  personId: string,
  { date, deposit }: ReceivablePayment,
) =>
  db.$transaction(async (tx) => {
    const receivable = await lockReceivable(tx, userId, id);
    const person = getPerson(receivable, personId);
    if (person.paidOn) {
      throw new HttpError(409, "Essa pessoa já está marcada como paga.");
    }
    await tx.receivablePerson.update({
      where: { id: personId },
      data: { paidOn: date },
    });
    if (deposit) {
      await createDeposit(
        tx,
        userId,
        getPersonDepositName(receivable, person),
        [{ ...person, paidOn: date }],
      );
    }
  });

export const unmarkAsPaid = (
  db: PrismaClient,
  userId: string,
  id: string,
  personId: string,
) =>
  db.$transaction(async (tx) => {
    const person = getPerson(await lockReceivable(tx, userId, id), personId);
    if (person.depositId) {
      throw new HttpError(
        409,
        "O valor já foi lançado. Desfaça o depósito antes de desmarcar.",
      );
    }
    await tx.receivablePerson.update({
      where: { id: personId },
      data: { paidOn: null },
    });
  });

/** Lança o que foi pago e ainda não entrou no saldo real. */
export const depositPaid = (
  db: PrismaClient,
  userId: string,
  id: string,
  mode: ReceivableDepositMode,
) =>
  db.$transaction(async (tx) => {
    const receivable = await lockReceivable(tx, userId, id);
    const toDeposit = receivable.people.filter(
      ({ paidOn, depositId }) => paidOn && !depositId,
    );
    if (toDeposit.length === 0) {
      throw new HttpError(409, "Não há valores pagos a lançar.");
    }
    if (mode === ReceivableDepositMode.SINGLE) {
      const name = `Reembolso: ${receivable.name}`;
      await createDeposit(tx, userId, name, toDeposit);
      return;
    }
    for (const person of toDeposit) {
      const name = getPersonDepositName(receivable, person);
      await createDeposit(tx, userId, name, [person]);
    }
  });

/** Desfaz um depósito. Quem estava nele volta para "pago". */
export const undoDeposit = (
  db: PrismaClient,
  userId: string,
  id: string,
  depositId: string,
) =>
  db.$transaction(async (tx) => {
    await lockReceivable(tx, userId, id);
    const { count } = await tx.receivablePerson.updateMany({
      where: { receivableId: id, depositId },
      data: { depositId: null },
    });
    if (count === 0) throw new HttpError(404, "Depósito não encontrado");
    await tx.transaction.delete({ where: { id: depositId } });
  });
