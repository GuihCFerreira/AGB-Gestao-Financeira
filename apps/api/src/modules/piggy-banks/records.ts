import {
  CategoryRole,
  getPiggyBankDepositName,
  getPiggyBankWithdrawalName,
  type PiggyBank,
  type PiggyBankEntryForm,
  startOfDay,
  TransactionPaymentMethod,
  TransactionType,
} from "@agb-finance/shared";
import type { PiggyBank as PiggyBankRecord, Prisma } from "@prisma/client";
import { ZERO } from "../../lib/amounts";
import { HttpError } from "../../lib/errors";

type Db = Prisma.TransactionClient;

/** Junta os totais, que saem sempre dos lançamentos. */
export const toPiggyBanks = async (
  db: Db,
  records: PiggyBankRecord[],
): Promise<PiggyBank[]> => {
  const totals = await db.transaction.groupBy({
    by: ["piggyBankId", "type"],
    where: { piggyBankId: { in: records.map(({ id }) => id) } },
    _sum: { amount: true },
  });
  return records.map((record) => {
    const { id, name, targetAmount, endDate, archivedAt, activePlanId } =
      record;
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
      hasActivePlan: activePlanId !== null,
      depositedTotal: deposited.toNumber(),
      withdrawnTotal: withdrawn.toNumber(),
      available: deposited.sub(withdrawn).toNumber(),
    };
  });
};

export const getPiggyBank = async (db: Db, userId: string, id: string) => {
  const record = await db.piggyBank.findFirst({ where: { id, userId } });
  if (!record) throw new HttpError(404, "Cofrinho não encontrado");
  const [piggyBank] = await toPiggyBanks(db, [record]);
  return piggyBank!;
};

/**
 * Segura os cofrinhos até o fim da transação, para dois saques ao mesmo tempo
 * não passarem do disponível. A ordem fixa evita que dois pedidos se travem.
 */
export const lockPiggyBanks = async (tx: Db, ids: (string | null)[]) => {
  const uniqueIds = [...new Set(ids)].filter((id) => id !== null).sort();
  for (const id of uniqueIds) {
    await tx.$queryRaw`SELECT "id" FROM "PiggyBank" WHERE "id" = ${id} FOR UPDATE`;
  }
  return uniqueIds;
};

export const lockPiggyBank = async (tx: Db, userId: string, id: string) => {
  await lockPiggyBanks(tx, [id]);
  return getPiggyBank(tx, userId, id);
};

export const assertIsActive = ({ name, isArchived }: PiggyBank) => {
  if (isArchived) {
    throw new HttpError(
      409,
      `O cofrinho ${name} está arquivado. Desarquive antes.`,
    );
  }
};

/** Lança um depósito (investimento) ou um saque (depósito) do cofrinho. */
export const createPiggyBankTransaction = async (
  tx: Db,
  userId: string,
  { id, name }: PiggyBank,
  { amount, date }: PiggyBankEntryForm,
  type: "INVESTMENT" | "DEPOSIT",
) => {
  const category = await tx.category.findUniqueOrThrow({
    where: { userId_role: { userId, role: CategoryRole.PIGGY_BANK } },
  });
  const getName =
    type === TransactionType.DEPOSIT
      ? getPiggyBankWithdrawalName
      : getPiggyBankDepositName;
  return tx.transaction.create({
    data: {
      userId,
      name: getName(name),
      type,
      amount,
      categoryId: category.id,
      paymentMethod: TransactionPaymentMethod.PIX,
      date: startOfDay(date),
      settledOn: date,
      piggyBankId: id,
    },
  });
};
