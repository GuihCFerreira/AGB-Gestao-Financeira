import {
  AI_PLAN_CYCLE_HOURS,
  AI_PLANS_PER_CYCLE,
  type AiPlanQuota,
} from "@agb-finance/shared";
import type { Prisma, PrismaClient } from "@prisma/client";
import { getUsage, inCurrentCycle, lockUsage } from "../../lib/ai-usage";

const RULE = { limit: AI_PLANS_PER_CYCLE, hours: AI_PLAN_CYCLE_HOURS };

const getCycle = async (
  db: Prisma.TransactionClient,
  userId: string,
  now: Date,
) =>
  getUsage(
    await db.aiPlanGeneration.findMany({
      where: { userId, cycleStartedAt: inCurrentCycle(RULE.hours, now) },
    }),
    RULE,
  );

export const getPlanQuota = async (
  db: Prisma.TransactionClient,
  userId: string,
): Promise<AiPlanQuota> => {
  const { remaining, renewsAt } = await getCycle(db, userId, new Date());
  return { remaining, renewsAt: renewsAt && renewsAt.toISOString() };
};

/** Registra o uso de uma geração, ou devolve `null` se a cota acabou. */
export const reserveGeneration = (db: PrismaClient, userId: string) =>
  db.$transaction(async (tx) => {
    await lockUsage(tx, userId);
    const now = new Date();
    const { startedAt, remaining } = await getCycle(tx, userId, now);
    if (remaining === 0) return null;
    return tx.aiPlanGeneration.create({
      data: { userId, cycleStartedAt: startedAt ?? now },
    });
  });
