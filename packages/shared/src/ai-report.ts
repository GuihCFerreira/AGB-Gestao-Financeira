import { formatShortDateTime } from "./date";

/** Novas tentativas, se a pessoa não gostar do primeiro relatório. */
export const AI_REPORT_RETRIES = 2;
export const AI_REPORTS_PER_CYCLE = 1 + AI_REPORT_RETRIES;
/** O ciclo começa no primeiro relatório. Depois dele, a cota volta inteira. */
export const AI_REPORT_CYCLE_HOURS = 24;

export interface AiReport {
  report: string;
  /** Mês analisado, como `AAAA-MM`. */
  referenceMonth: string;
  createdAt: string;
}

export interface AiReportQuota {
  /** Quantos relatórios ainda podem ser gerados agora. */
  remaining: number;
  /** Quando a cota volta inteira, ou `null` se nenhum foi usado no ciclo. */
  renewsAt: string | null;
  /** Até quando esperar depois de uma falha da IA, ou `null`. */
  retryAt: string | null;
  /** O último gerado, para consulta. Só vem quando a cota acabou. */
  lastReport: AiReport | null;
}

export const getReportWaitMessage = (retryAt: Date | string) =>
  `Não foi possível gerar o relatório. Tente novamente a partir de ${formatShortDateTime(retryAt)}.`;
