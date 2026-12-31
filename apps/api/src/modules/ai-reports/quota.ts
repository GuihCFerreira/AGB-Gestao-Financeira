import {
  AI_REPORT_CYCLE_HOURS,
  AI_REPORTS_PER_CYCLE,
  type AiReport,
  type AiReportQuota,
  formatDateTime,
} from "@finance-ai/shared";
import type {
  AiReport as AiReportRecord,
  Prisma,
  PrismaClient,
} from "@prisma/client";
import { addHours, subHours } from "date-fns";
import { HttpError } from "../../lib/errors";

/** Relatório como a API devolve, ou `null` se o texto não foi guardado. */
const serializeReport = ({
  content,
  referenceMonth,
  createdAt,
}: AiReportRecord): AiReport | null =>
  content && referenceMonth
    ? { report: content, referenceMonth, createdAt: createdAt.toISOString() }
    : null;

/** Início do ciclo atual, se houver um, e os relatórios dele, dos mais novos. */
const getCycle = async (
  db: Prisma.TransactionClient,
  userId: string,
  now: Date,
) => {
  // Um ciclo só começa quando o anterior acaba, então todos são do mesmo.
  const reports = await db.aiReport.findMany({
    where: {
      userId,
      cycleStartedAt: { gt: subHours(now, AI_REPORT_CYCLE_HOURS) },
    },
    orderBy: { createdAt: "desc" },
  });
  return {
    startedAt: reports[0]?.cycleStartedAt ?? null,
    used: reports.length,
    reports,
  };
};

const getRenewalDate = (startedAt: Date) =>
  addHours(startedAt, AI_REPORT_CYCLE_HOURS);

export const getQuota = async (
  db: PrismaClient,
  userId: string,
): Promise<AiReportQuota> => {
  const { startedAt, used, reports } = await getCycle(db, userId, new Date());
  const remaining = Math.max(AI_REPORTS_PER_CYCLE - used, 0);
  return {
    remaining,
    renewsAt: startedAt && getRenewalDate(startedAt).toISOString(),
    // Um que ainda está sendo gerado não tem texto, então vale o anterior.
    lastReport:
      remaining === 0
        ? (reports.map(serializeReport).find((report) => report !== null) ??
          null)
        : null,
  };
};

/** Registra o uso de um relatório, ou recusa se a cota do ciclo acabou. */
export const reserveReport = (db: PrismaClient, userId: string) =>
  db.$transaction(async (tx) => {
    // Um pedido por vez, para que dois simultâneos não passem do limite.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    const now = new Date();
    const { startedAt, used } = await getCycle(tx, userId, now);
    if (startedAt && used >= AI_REPORTS_PER_CYCLE) {
      throw new HttpError(
        429,
        `Você já gerou os ${AI_REPORTS_PER_CYCLE} relatórios disponíveis. O próximo libera em ${formatDateTime(getRenewalDate(startedAt))}.`,
      );
    }
    return tx.aiReport.create({
      data: { userId, cycleStartedAt: startedAt ?? now },
    });
  });
