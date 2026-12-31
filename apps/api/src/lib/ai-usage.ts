import type { Prisma } from "@prisma/client";
import { addHours, subHours } from "date-fns";

interface CycleRule {
  /** Quantos usos cabem em um ciclo. */
  limit: number;
  hours: number;
}

/** Filtro dos usos do ciclo atual, que começa no primeiro uso. */
export const inCurrentCycle = (hours: number, now: Date) => ({
  gt: subHours(now, hours),
});

/**
 * Situação da cota, a partir dos usos do ciclo atual. Um ciclo só começa quando
 * o anterior acaba, então todos têm o mesmo início.
 */
export const getUsage = (
  uses: { cycleStartedAt: Date | null }[],
  { limit, hours }: CycleRule,
) => {
  const startedAt = uses[0]?.cycleStartedAt ?? null;
  return {
    startedAt,
    remaining: Math.max(limit - uses.length, 0),
    renewsAt: startedAt && addHours(startedAt, hours),
  };
};

/** Um pedido por vez, para que dois simultâneos não passem do limite. */
export const lockUsage = (tx: Prisma.TransactionClient, userId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
