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
const getToday = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

const startOfDay = (date: string) =>
  new Date(`${date}T00:00:00${APP_UTC_OFFSET}`);

export const getCurrentPeriod = (now = new Date()): Period => {
  const [year, month] = getToday(now).split("-");
  return { year: year!, month: month! };
};

/** Intervalo [gte, lt) do mês informado. */
export const getMonthDateRange = ({ year, month }: Period) => {
  const nextMonth =
    month === "12"
      ? `${Number(year) + 1}-01`
      : `${year}-${String(Number(month) + 1).padStart(2, "0")}`;
  return {
    gte: startOfDay(`${year}-${month}-01`),
    lt: startOfDay(`${nextMonth}-01`),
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
