import type { Prisma, PrismaClient } from "@prisma/client";
import { addHours } from "date-fns";
import { lockUsage } from "../../lib/ai-usage";

/** Espera depois da 1ª, da 2ª e da 3ª falha, em horas desde a primeira. */
const WAIT_HOURS = [1, 6, 24];
/** Depois da tabela, a espera conta a partir da falha mais recente. */
const LAST_WAIT_HOURS = 24;

/** Quando liberar uma nova tentativa, pulando os prazos que já passaram. */
export const getRetryAt = (firstFailedAt: Date, count: number, now: Date) =>
  WAIT_HOURS.slice(count - 1)
    .map((hours) => addHours(firstFailedAt, hours))
    .find((retryAt) => retryAt > now) ?? addHours(now, LAST_WAIT_HOURS);

/** Até quando a pessoa precisa esperar, ou `null` se já pode tentar. */
export const getCurrentWait = async (
  db: Prisma.TransactionClient,
  userId: string,
  now: Date,
) => {
  const failure = await db.aiReportFailure.findUnique({ where: { userId } });
  return failure && failure.retryAt > now ? failure.retryAt : null;
};

/** Conta a falha, devolve o uso do relatório e diz quando tentar de novo. */
export const recordFailure = (
  db: PrismaClient,
  userId: string,
  reportId: string,
) =>
  db.$transaction(async (tx) => {
    await lockUsage(tx, userId);
    await tx.aiReport.delete({ where: { id: reportId } });
    const now = new Date();
    const previous = await tx.aiReportFailure.findUnique({ where: { userId } });
    // Outro pedido feito ao mesmo tempo já falhou, e os dois contam como um.
    if (previous && previous.retryAt > now) return previous.retryAt;

    const firstFailedAt = previous?.firstFailedAt ?? now;
    const count = (previous?.count ?? 0) + 1;
    const data = {
      firstFailedAt,
      count,
      retryAt: getRetryAt(firstFailedAt, count, now),
    };
    await tx.aiReportFailure.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return data.retryAt;
  });
