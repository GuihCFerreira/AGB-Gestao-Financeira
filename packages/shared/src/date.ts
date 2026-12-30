import { z } from "zod";

/**
 * Fuso usado para decidir em que mês uma transação cai e para exibir datas.
 * É fixo para que o resultado não dependa do fuso do servidor.
 */
export const APP_TIME_ZONE = "America/Sao_Paulo";
const APP_UTC_OFFSET = "-03:00";

export const monthSchema = z.string().regex(/^(0[1-9]|1[0-2])$/);
export const monthQuerySchema = z.object({ month: monthSchema });

const getCurrentYearAndMonth = (now: Date) => {
  const [year, month] = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  })
    .format(now)
    .split("-");
  return { year: Number(year), month: month! };
};

export const getCurrentMonth = (now = new Date()) =>
  getCurrentYearAndMonth(now).month;

/** Intervalo [gte, lt) do mês informado, no ano corrente. */
export const getMonthDateRange = (month: string, now = new Date()) => {
  const { year } = getCurrentYearAndMonth(now);
  const startOf = (year: number, month: number) =>
    new Date(
      `${year}-${String(month).padStart(2, "0")}-01T00:00:00${APP_UTC_OFFSET}`,
    );
  const monthNumber = Number(month);
  return {
    gte: startOf(year, monthNumber),
    lt:
      monthNumber === 12
        ? startOf(year + 1, 1)
        : startOf(year, monthNumber + 1),
  };
};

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
