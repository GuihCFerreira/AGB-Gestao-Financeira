import {
  CategoryRole,
  getPiggyBankDepositName,
  getPiggyBankWithdrawalName,
  type PiggyBank,
  type PiggyBankDetails,
  type PiggyBankEntryForm,
  type PiggyBankForm,
  type PiggyBankSummary,
  startOfDay,
  TransactionPaymentMethod,
  TransactionType,
} from "@finance-ai/shared";
import {
  Prisma,
  type PiggyBank as PiggyBankRecord,
  type PrismaClient,
} from "@prisma/client";
import { sumAmounts, ZERO } from "../../lib/amounts";
import { HttpError } from "../../lib/errors";
import {
  serializeTransaction,
  transactionInclude,
} from "../transactions/serialize";

type Db = Prisma.TransactionClient;

const newestFirst = [
  { date: "desc" },
  { createdAt: "desc" },
] satisfies Prisma.TransactionOrderByWithRelationInput[];

/** Junta os totais, que saem sempre dos lançamentos. */
const toPiggyBanks = async (
  db: Db,
  records: PiggyBankRecord[],
): Promise<PiggyBank[]> => {
  const totals = await db.transaction.groupBy({
    by: ["piggyBankId", "type"],
    where: { piggyBankId: { in: records.map(({ id }) => id) } },
    _sum: { amount: true },
  });
  return records.map(({ id, name, targetAmount, endDate, archivedAt }) => {
    const getTotal = (type: TransactionType) =>
      totals.find((total) => total.piggyBankId === id && total.type === type)
        ?._sum.amount ?? ZERO;
    const deposited = getTotal(TransactionType.INVESTMENT);
    const withdrawn = getTotal(TransactionType.DEPOSIT);
    return {
      id,
      name,
      targetAmount: targetAmount?.toNumber() ?? null,
      endDate,
      isArchived: archivedAt !== null,
      depositedTotal: deposited.toNumber(),
      withdrawnTotal: withdrawn.toNumber(),
      available: deposited.sub(withdrawn).toNumber(),
    };
  });
};

export const getPiggyBanks = async (db: Db, userId: string) =>
  toPiggyBanks(
    db,
    await db.piggyBank.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }),
  );

const getPiggyBank = async (db: Db, userId: string, id: string) => {
  const record = await db.piggyBank.findFirst({ where: { id, userId } });
  if (!record) throw new HttpError(404, "Cofrinho não encontrado");
  const [piggyBank] = await toPiggyBanks(db, [record]);
  return piggyBank!;
};

export const getPiggyBankDetails = async (
  db: Db,
  userId: string,
  id: string,
): Promise<PiggyBankDetails> => {
  const piggyBank = await getPiggyBank(db, userId, id);
  const transactions = await db.transaction.findMany({
    where: { userId, piggyBankId: id },
    include: transactionInclude,
    orderBy: newestFirst,
  });
  return {
    ...piggyBank,
    transactions: transactions.map(serializeTransaction),
  };
};

export const getPiggyBankSummary = async (
  db: Db,
  userId: string,
): Promise<PiggyBankSummary> => {
  const [piggyBanks, unassigned] = await Promise.all([
    getPiggyBanks(db, userId),
    db.transaction.findMany({
      where: { userId, type: TransactionType.INVESTMENT, piggyBankId: null },
      include: transactionInclude,
      orderBy: newestFirst,
    }),
  ]);
  const inPiggyBanks = sumAmounts(
    piggyBanks.map(({ available }) => ({
      amount: new Prisma.Decimal(available),
    })),
  );
  const unassignedTotal = sumAmounts(unassigned);
  return {
    savedTotal: inPiggyBanks.add(unassignedTotal).toNumber(),
    piggyBanksTotal: inPiggyBanks.toNumber(),
    unassignedTotal: unassignedTotal.toNumber(),
    unassigned: unassigned.map(serializeTransaction),
  };
};

/**
 * Segura os cofrinhos até o fim da transação, para dois saques ao mesmo tempo
 * não passarem do disponível. A ordem fixa evita que dois pedidos se travem.
 */
const lockPiggyBanks = async (tx: Db, ids: (string | null)[]) => {
  const uniqueIds = [...new Set(ids)].filter((id) => id !== null).sort();
  for (const id of uniqueIds) {
    await tx.$queryRaw`SELECT "id" FROM "PiggyBank" WHERE "id" = ${id} FOR UPDATE`;
  }
  return uniqueIds;
};

const lockPiggyBank = async (tx: Db, userId: string, id: string) => {
  await lockPiggyBanks(tx, [id]);
  return getPiggyBank(tx, userId, id);
};

const assertIsActive = ({ name, isArchived }: PiggyBank) => {
  if (isArchived) {
    throw new HttpError(
      409,
      `O cofrinho ${name} está arquivado. Desarquive antes.`,
    );
  }
};

/**
 * Faz uma mudança em um investimento ou saque que está, ou vai passar a estar,
 * em um cofrinho. Nada é salvo se algum disponível ficar negativo.
 */
export const changePiggyBankTransaction = async <T>(
  tx: Db,
  userId: string,
  { from, to }: { from: string | null; to: string | null },
  change: () => Promise<T>,
) => {
  const ids = await lockPiggyBanks(tx, [from, to]);
  if (to && to !== from) {
    const target = await tx.piggyBank.findFirst({ where: { id: to, userId } });
    if (!target) {
      throw new HttpError(409, "Esse cofrinho não existe mais. Escolha outro.");
    }
    assertIsActive(await getPiggyBank(tx, userId, to));
  }
  const result = await change();
  for (const id of ids) {
    const { name, available } = await getPiggyBank(tx, userId, id);
    if (available < 0) {
      throw new HttpError(
        409,
        `Parte desse dinheiro já foi sacada do cofrinho ${name}, e o disponível ficaria negativo.`,
      );
    }
  }
  return result;
};

export const moveInvestment = (
  db: PrismaClient,
  userId: string,
  id: string,
  piggyBankId: string | null,
) =>
  db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${id} FOR UPDATE`;
    const transaction = await tx.transaction.findFirst({
      where: { id, userId },
    });
    if (!transaction) throw new HttpError(404, "Transação não encontrada");
    if (transaction.type !== TransactionType.INVESTMENT) {
      throw new HttpError(409, "Só investimentos podem ir para um cofrinho.");
    }
    await changePiggyBankTransaction(
      tx,
      userId,
      { from: transaction.piggyBankId, to: piggyBankId },
      () => tx.transaction.update({ where: { id }, data: { piggyBankId } }),
    );
  });

const assertNameIsAvailable = async (
  db: Db,
  userId: string,
  name: string,
  ignoredId?: string,
) => {
  const count = await db.piggyBank.count({
    where: {
      userId,
      name: { equals: name, mode: "insensitive" },
      id: { not: ignoredId },
    },
  });
  if (count > 0) {
    throw new HttpError(409, "Já existe um cofrinho com esse nome.");
  }
};

export const createPiggyBank = (
  db: PrismaClient,
  userId: string,
  data: PiggyBankForm,
) =>
  db.$transaction(async (tx) => {
    await assertNameIsAvailable(tx, userId, data.name);
    return tx.piggyBank.create({ data: { ...data, userId } });
  });

export const updatePiggyBank = (
  db: PrismaClient,
  userId: string,
  id: string,
  data: PiggyBankForm,
) =>
  db.$transaction(async (tx) => {
    const previous = await lockPiggyBank(tx, userId, id);
    await assertNameIsAvailable(tx, userId, data.name, id);
    await tx.piggyBank.update({ where: { id }, data });
    // Os lançamentos criados pelo cofrinho levam o nome dele.
    for (const getName of [
      getPiggyBankDepositName,
      getPiggyBankWithdrawalName,
    ]) {
      await tx.transaction.updateMany({
        where: { piggyBankId: id, name: getName(previous.name) },
        data: { name: getName(data.name) },
      });
    }
  });

export const setPiggyBankArchived = (
  db: PrismaClient,
  userId: string,
  id: string,
  isArchived: boolean,
) =>
  db.$transaction(async (tx) => {
    await lockPiggyBank(tx, userId, id);
    await tx.piggyBank.update({
      where: { id },
      data: { archivedAt: isArchived ? new Date() : null },
    });
  });

/** Exclui o cofrinho. Os investimentos dele ficam sem nenhum. */
export const deletePiggyBank = (db: PrismaClient, userId: string, id: string) =>
  db.$transaction(async (tx) => {
    const { name, withdrawnTotal } = await lockPiggyBank(tx, userId, id);
    if (withdrawnTotal > 0) {
      throw new HttpError(
        409,
        `O cofrinho ${name} já teve saques, então só pode ser arquivado.`,
      );
    }
    await tx.piggyBank.delete({ where: { id } });
  });

/** Lança um depósito (investimento) ou um saque (depósito) do cofrinho. */
const createEntry = (
  db: PrismaClient,
  userId: string,
  id: string,
  { amount, date }: PiggyBankEntryForm,
  type: "INVESTMENT" | "DEPOSIT",
) =>
  db.$transaction(async (tx) => {
    const piggyBank = await lockPiggyBank(tx, userId, id);
    assertIsActive(piggyBank);
    const isWithdrawal = type === TransactionType.DEPOSIT;
    if (isWithdrawal && amount > piggyBank.available) {
      throw new HttpError(409, "O saque não pode passar do disponível.");
    }
    const category = await tx.category.findUniqueOrThrow({
      where: { userId_role: { userId, role: CategoryRole.PIGGY_BANK } },
    });
    const getName = isWithdrawal
      ? getPiggyBankWithdrawalName
      : getPiggyBankDepositName;
    return tx.transaction.create({
      data: {
        userId,
        name: getName(piggyBank.name),
        type,
        amount,
        categoryId: category.id,
        paymentMethod: TransactionPaymentMethod.PIX,
        date: startOfDay(date),
        settledOn: date,
        piggyBankId: id,
      },
    });
  });

export const depositInPiggyBank = (
  db: PrismaClient,
  userId: string,
  id: string,
  entry: PiggyBankEntryForm,
) => createEntry(db, userId, id, entry, TransactionType.INVESTMENT);

export const withdrawFromPiggyBank = (
  db: PrismaClient,
  userId: string,
  id: string,
  entry: PiggyBankEntryForm,
) => createEntry(db, userId, id, entry, TransactionType.DEPOSIT);
