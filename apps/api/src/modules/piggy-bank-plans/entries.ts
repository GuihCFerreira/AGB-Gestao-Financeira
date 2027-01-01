import {
  type ConfirmPlanMonth,
  formatReferenceMonth,
  getPlanProgress,
  type PiggyBank,
  type PiggyBankPlanTracking,
  simulateConfirmation,
  sumMoney,
  toCents,
  TransactionType,
} from "@agb-finance/shared";
import type {
  PiggyBankPlan as PiggyBankPlanRecord,
  Prisma,
  PrismaClient,
} from "@prisma/client";
import { HttpError } from "../../lib/errors";
import {
  assertIsActive,
  createPiggyBankTransaction,
  lockPiggyBank,
} from "../piggy-banks/records";

type Db = Prisma.TransactionClient;

export const toReais = (amounts: bigint[]) =>
  amounts.map((amount) => Number(amount) / 100);

/** Se o cofrinho tiver um plano ativo, um depósito fora dele conta como extra. */
export const addPlanExtra = async (
  tx: Db,
  piggyBankId: string,
  transactionId: string,
) => {
  const plan = await tx.piggyBankPlan.findFirst({
    where: { activeIn: { id: piggyBankId } },
  });
  if (!plan) return;
  await tx.piggyBankPlanEntry.create({
    data: { planId: plan.id, transactionId },
  });
};

/** O que aconteceu desde a escolha do plano ativo. */
export const getTracking = async (
  db: Db,
  { id, amounts }: Pick<PiggyBankPlanRecord, "id" | "amounts">,
  {
    targetAmount,
    depositedTotal,
  }: Pick<PiggyBank, "targetAmount" | "depositedTotal">,
): Promise<PiggyBankPlanTracking> => {
  const records = await db.piggyBankPlanEntry.findMany({
    where: { planId: id },
    include: { transaction: { select: { amount: true } } },
    orderBy: { id: "asc" },
  });
  const entries = records.map(({ id, month, distributes, transaction }) => ({
    id,
    month,
    distributes,
    amount: transaction?.amount.toNumber() ?? 0,
  }));
  // Com o plano ativo a meta não muda, então ela menos o planejado é o que
  // estava guardado na escolha.
  const previousTotal = sumMoney([
    targetAmount ?? 0,
    ...toReais(amounts).map((amount) => -amount),
  ]);
  return {
    entries,
    previousChange: sumMoney([
      depositedTotal,
      ...entries.map(({ amount }) => -amount),
      -previousTotal,
    ]),
  };
};

const lockActivePlan = async (tx: Db, userId: string, piggyBankId: string) => {
  const piggyBank = await lockPiggyBank(tx, userId, piggyBankId);
  assertIsActive(piggyBank);
  const plan = await tx.piggyBankPlan.findFirst({
    where: { activeIn: { id: piggyBankId } },
  });
  if (!plan) throw new HttpError(409, "Este cofrinho não tem um plano ativo.");
  return { piggyBank, plan };
};

export const confirmMonth = (
  db: PrismaClient,
  userId: string,
  piggyBankId: string,
  { month, amount, date, distributes }: ConfirmPlanMonth,
) =>
  db.$transaction(async (tx) => {
    const { piggyBank, plan } = await lockActivePlan(tx, userId, piggyBankId);
    const trackedPlan = {
      startMonth: plan.startMonth,
      amounts: toReais(plan.amounts),
      tracking: await getTracking(tx, plan, piggyBank),
    };
    const { nextMonth } = getPlanProgress(trackedPlan);
    if (!nextMonth) {
      throw new HttpError(409, "Este plano não tem mais meses pendentes.");
    }
    if (nextMonth.month !== month) {
      throw new HttpError(
        409,
        `O próximo mês a confirmar é ${formatReferenceMonth(nextMonth.month)}.`,
      );
    }
    const { shortage, canDistribute } = simulateConfirmation(
      trackedPlan,
      amount,
    );
    if (shortage > 0 && canDistribute && distributes === null) {
      throw new HttpError(409, "Escolha o que fazer com o valor que faltou.");
    }
    const transaction =
      toCents(amount) > 0
        ? await createPiggyBankTransaction(
            tx,
            userId,
            piggyBank,
            { amount, date },
            TransactionType.INVESTMENT,
          )
        : null;
    await tx.piggyBankPlanEntry.create({
      data: {
        planId: plan.id,
        transactionId: transaction?.id,
        month,
        // Sem falta não houve escolha. Se uma edição criar uma, fica em aberto.
        distributes: shortage > 0 && canDistribute && distributes === true,
      },
    });
  });

/** Desfaz um mês confirmado com zero, que não tem um lançamento para excluir. */
export const undoEmptyMonth = (
  db: PrismaClient,
  userId: string,
  piggyBankId: string,
  entryId: number,
) =>
  db.$transaction(async (tx) => {
    const { plan } = await lockActivePlan(tx, userId, piggyBankId);
    const { count } = await tx.piggyBankPlanEntry.deleteMany({
      where: { id: entryId, planId: plan.id, transactionId: null },
    });
    if (count === 0) {
      throw new HttpError(
        409,
        "Esse mês tem um depósito. Para desfazer, exclua o lançamento dele.",
      );
    }
  });
