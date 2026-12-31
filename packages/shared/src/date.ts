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

const dateStringFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Dia, no fuso do app, em que um instante cai, como `AAAA-MM-DD`. */
export const toDateString = (date: Date) => dateStringFormat.format(date);

export const getToday = (now = new Date()) => toDateString(now);

/**
 * Se um instante cai entre dois dias `AAAA-MM-DD`, contando os dois. Um limite
 * vazio não restringe.
 */
export const isBetweenDays = (date: string, from: string, to: string) => {
  if (!from && !to) return true;
  const day = toDateString(new Date(date));
  return (!from || day >= from) && (!to || day <= to);
};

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

export const referenceMonthSchema = z
  .string()
  .regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/);

export const addMonths = (referenceMonth: string, months: number) => {
  const [year, month] = referenceMonth.split("-").map(Number);
  const total = year! * 12 + month! - 1 + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
};

export const getNextReferenceMonth = (referenceMonth: string) =>
  addMonths(referenceMonth, 1);

export const getPreviousReferenceMonth = (referenceMonth: string) =>
  addMonths(referenceMonth, -1);

/** Mês por extenso, como "janeiro de 2027". */
export const formatReferenceMonth = (referenceMonth: string) =>
  getChargeDate(referenceMonth, 1).toLocaleDateString("pt-BR", {
    timeZone: APP_TIME_ZONE,
    month: "long",
    year: "numeric",
  });

/** Data como `AAAA-MM-DD`, dentro de um intervalo razoável de anos. */
export const dateStringSchema = z.iso
  .date({ error: "A data é inválida." })
  .refine((date) => date >= "2000-01-01" && date <= "2099-12-31", {
    error: "A data é inválida.",
  });

/** Data de algo que já aconteceu, como um pagamento. */
export const pastDateSchema = dateStringSchema.refine(
  (date) => date <= getToday(),
  { error: "A data não pode ser futura." },
);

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

const formatTime = (date: Date | string) =>
  new Date(date).toLocaleTimeString("pt-BR", {
    timeZone: APP_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });

/** Dia e hora, como "31/12/2026 às 14:30". */
export const formatDateTime = (date: Date | string) =>
  `${formatDate(date)} às ${formatTime(date)}`;

/** Dia e hora sem o ano, como "31/12 às 14:30", para prazos curtos. */
export const formatShortDateTime = (date: Date | string) =>
  `${formatDate(date).slice(0, 5)} às ${formatTime(date)}`;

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
