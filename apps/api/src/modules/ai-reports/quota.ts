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
import { getUsage, inCurrentCycle, lockUsage } from "../../lib/ai-usage";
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

const RULE = { limit: AI_REPORTS_PER_CYCLE, hours: AI_REPORT_CYCLE_HOURS };

/** Relatórios do ciclo atual, do mais novo ao mais antigo, e a cota. */
const getCycle = async (
  db: Prisma.TransactionClient,
  userId: string,
  now: Date,
) => {
  const reports = await db.aiReport.findMany({
    where: { userId, cycleStartedAt: inCurrentCycle(RULE.hours, now) },
    orderBy: { createdAt: "desc" },
  });
  return { reports, ...getUsage(reports, RULE) };
};

export const getQuota = async (
  db: PrismaClient,
  userId: string,
): Promise<AiReportQuota> => {
  const { reports, remaining, renewsAt } = await getCycle(
    db,
    userId,
    new Date(),
  );
  return {
    remaining,
    renewsAt: renewsAt && renewsAt.toISOString(),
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
    await lockUsage(tx, userId);
    const now = new Date();
    const { startedAt, remaining, renewsAt } = await getCycle(tx, userId, now);
    if (renewsAt && remaining === 0) {
      throw new HttpError(
        429,
        `Você já gerou os ${AI_REPORTS_PER_CYCLE} relatórios disponíveis. O próximo libera em ${formatDateTime(renewsAt)}.`,
      );
    }
    return tx.aiReport.create({
      data: { userId, cycleStartedAt: startedAt ?? now },
    });
  });
