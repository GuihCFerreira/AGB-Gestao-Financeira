import { z } from "zod";

/**
 * Fuso usado para decidir em que mês uma transação cai e para exibir datas.
 * É fixo para que o resultado não dependa do fuso do servidor.
 */
export const APP_TIME_ZONE = "America/Sao_Paulo";
const APP_UTC_OFFSET = "-03:00";

export const monthSchema = z.string().regex(/^(0[1-9]|1[0-2])$/);
export const yearSchema = z.string().regex(/^(19|20)\d{2}$/);
export const periodSchema = z.object({ year: yearSchema, month: monthSchema });
/** Mês de um ano, como `{ year: "2026", month: "02" }`. */
export type Period = z.infer<typeof periodSchema>;

/** Data de hoje no fuso do app, como `AAAA-MM-DD`. */
export const getToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

/** Início do dia, no fuso do app, de uma data `AAAA-MM-DD`. */
export const startOfDay = (date: string) =>
  new Date(`${date}T00:00:00${APP_UTC_OFFSET}`);

export const getCurrentPeriod = (now = new Date()): Period => {
  const [year, month] = getToday(now).split("-");
  return { year: year!, month: month! };
};

/**
 * Mês a que um lançamento se refere, como `AAAA-MM`. Nesse formato, a ordem
 * alfabética é a cronológica.
 */
export const toReferenceMonth = ({ year, month }: Period) => `${year}-${month}`;

export const getNextReferenceMonth = (referenceMonth: string) => {
  const [year, month] = referenceMonth.split("-");
  return month === "12"
    ? `${Number(year) + 1}-01`
    : `${year}-${String(Number(month) + 1).padStart(2, "0")}`;
};

export const getPreviousReferenceMonth = (referenceMonth: string) => {
  const [year, month] = referenceMonth.split("-");
  return month === "01"
    ? `${Number(year) - 1}-12`
    : `${year}-${String(Number(month) - 1).padStart(2, "0")}`;
};

/** Data da cobrança no mês. Se o dia não existir nele, usa o último. */
export const getChargeDate = (referenceMonth: string, day: number) => {
  const [year, month] = referenceMonth.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
  const chargeDay = String(Math.min(day, lastDay)).padStart(2, "0");
  return startOfDay(`${referenceMonth}-${chargeDay}`);
};

/** Intervalo [gte, lt) do mês informado. */
export const getMonthDateRange = (period: Period) => {
  const referenceMonth = toReferenceMonth(period);
  return {
    gte: getChargeDate(referenceMonth, 1),
    lt: getChargeDate(getNextReferenceMonth(referenceMonth), 1),
  };
};

/** A partir deste instante, um lançamento é previsto em vez de realizado. */
export const getPlannedStart = (now = new Date()) =>
  new Date(startOfDay(getToday(now)).getTime() + 24 * 60 * 60 * 1000);

/** Lançamentos de amanhã em diante são previstos; os de hoje, realizados. */
export const isPlannedDate = (date: Date, now = new Date()) =>
  date >= getPlannedStart(now);

export const formatDate = (
  date: Date | string,
  month: "2-digit" | "short" | "long" = "2-digit",
) =>
  new Date(date).toLocaleDateString("pt-BR", {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month,
    year: "numeric",
  });
