import { z } from "zod";
import {
  dateStringSchema,
  getChargeDate,
  getCurrentPeriod,
  getNextReferenceMonth,
  getPreviousReferenceMonth,
  getToday,
  startOfDay,
  toReferenceMonth,
} from "./date";
import { toCents } from "./money";
import { type TransactionCategory, transactionFormSchema } from "./transaction";

export const daySchema = z
  .number({ error: "O dia é obrigatório." })
  .int()
  .min(1, { error: "O dia deve ser entre 1 e 31." })
  .max(31, { error: "O dia deve ser entre 1 e 31." });

export const creditCardFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "O nome é obrigatório." })
    .max(60, { error: "O nome deve ter no máximo 60 caracteres." }),
  institution: z
    .string()
    .trim()
    .max(60, { error: "A instituição deve ter no máximo 60 caracteres." })
    .transform((value) => value || null)
    .nullable(),
  closingDay: daySchema,
  dueDay: daySchema,
});
export type CreditCardForm = z.infer<typeof creditCardFormSchema>;

export const creditCardIdSchema = z.cuid({ error: "Escolha um cartão." });

/** Cartão como a API devolve em JSON. */
export interface CreditCard {
  id: string;
  name: string;
  institution: string | null;
  closingDay: number;
  dueDay: number;
  /** Com lançamentos, os dias não mudam mais e o cartão não pode ser excluído. */
  hasTransactions: boolean;
}

// A fatura não fica gravada: é identificada pelo cartão e pelo mês do
// vencimento (`AAAA-MM`), e tudo o mais sai destas regras.

export type BillingCycle = Pick<CreditCardForm, "closingDay" | "dueDay">;

// Um vencimento com dia até o do fechamento só pode ser no mês seguinte.
const isDueInClosingMonth = ({ closingDay, dueDay }: BillingCycle) =>
  dueDay > closingDay;

const getClosingMonth = (invoiceMonth: string, cycle: BillingCycle) =>
  isDueInClosingMonth(cycle)
    ? invoiceMonth
    : getPreviousReferenceMonth(invoiceMonth);

const getInvoiceMonthByClosing = (closingMonth: string, cycle: BillingCycle) =>
  isDueInClosingMonth(cycle)
    ? closingMonth
    : getNextReferenceMonth(closingMonth);

export const getClosingDate = (invoiceMonth: string, cycle: BillingCycle) =>
  getChargeDate(getClosingMonth(invoiceMonth, cycle), cycle.closingDay);

export const getDueDate = (invoiceMonth: string, cycle: BillingCycle) =>
  getChargeDate(invoiceMonth, cycle.dueDay);

/**
 * Fatura de uma compra feita na data (`AAAA-MM-DD`). A do dia do fechamento já
 * vai para a seguinte.
 */
export const getInvoiceMonth = (date: string, cycle: BillingCycle) => {
  const month = date.slice(0, 7);
  const isBeforeClosing =
    startOfDay(date) < getChargeDate(month, cycle.closingDay);
  return getInvoiceMonthByClosing(
    isBeforeClosing ? month : getNextReferenceMonth(month),
    cycle,
  );
};

export const getOpenInvoiceMonth = (cycle: BillingCycle, now = new Date()) =>
  getInvoiceMonth(getToday(now), cycle);

export const InvoiceStatus = {
  CLOSED: "CLOSED",
  OPEN: "OPEN",
  FUTURE: "FUTURE",
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export const getInvoiceStatus = (
  invoiceMonth: string,
  cycle: BillingCycle,
  now = new Date(),
): InvoiceStatus => {
  const openMonth = getOpenInvoiceMonth(cycle, now);
  if (invoiceMonth < openMonth) return InvoiceStatus.CLOSED;
  return invoiceMonth === openMonth ? InvoiceStatus.OPEN : InvoiceStatus.FUTURE;
};

// Nas assinaturas, os dias são comparados sem ajustar aos meses curtos. Assim,
// cada fatura recebe exatamente uma cobrança: com fechamento no dia 31 e
// cobrança no 30, as duas de fevereiro e março não caem juntas em uma só.

/** Fatura que recebe a cobrança de uma assinatura no mês. */
export const getSubscriptionInvoiceMonth = (
  chargeMonth: string,
  day: number,
  cycle: BillingCycle,
) =>
  getInvoiceMonthByClosing(
    day < cycle.closingDay ? chargeMonth : getNextReferenceMonth(chargeMonth),
    cycle,
  );

/** Mês em que cai a cobrança de uma assinatura que entra na fatura. */
export const getSubscriptionChargeMonth = (
  invoiceMonth: string,
  day: number,
  cycle: BillingCycle,
) => {
  const closingMonth = getClosingMonth(invoiceMonth, cycle);
  return day < cycle.closingDay
    ? closingMonth
    : getPreviousReferenceMonth(closingMonth);
};

/**
 * Mês da cobrança atual de uma assinatura: no cartão, o da fatura aberta; fora
 * dele, o do calendário.
 */
export const getCurrentChargeMonth = (
  day: number,
  cycle: BillingCycle | null,
  now = new Date(),
) =>
  cycle
    ? getSubscriptionChargeMonth(getOpenInvoiceMonth(cycle, now), day, cycle)
    : toReferenceMonth(getCurrentPeriod(now));

export interface InvoiceItem {
  id: string;
  name: string;
  amount: number;
  category: TransactionCategory;
  /** Data da compra ou da cobrança da assinatura. */
  date: string;
  /** Previsão de uma assinatura, ainda sem lançamento gravado. */
  isForecast: boolean;
  /** `null` quando o item vem de uma assinatura. */
  purchase: InvoicePurchase | null;
}

/** A compra de uma parcela, com o que o formulário de edição precisa. */
export interface InvoicePurchase {
  id: string;
  creditCardId: string;
  /** `AAAA-MM-DD` */
  date: string;
  installment: number;
  installments: number;
  totalAmount: number;
  /** Se há parcelas em faturas travadas (fechadas ou totalmente pagas). */
  hasLocked: boolean;
  /** Se há parcelas em faturas que não estão travadas. */
  hasEditable: boolean;
  /** Se há parcelas depois da fatura aberta. */
  hasNext: boolean;
}

/** Pagamento total ou parcial de uma fatura. */
export const invoicePaymentFormSchema = z.object({
  amount: transactionFormSchema.shape.amount.refine(
    (amount) => toCents(amount) > 0,
    { error: "O valor deve ser positivo." },
  ),
  /** `AAAA-MM-DD` */
  date: dateStringSchema.refine((date) => date <= getToday(), {
    error: "A data não pode ser futura.",
  }),
});
export type InvoicePaymentForm = z.infer<typeof invoicePaymentFormSchema>;

export const invoicePaymentIdSchema = z.cuid();

export interface InvoicePayment {
  id: string;
  amount: number;
  /** `AAAA-MM-DD` */
  date: string;
}

/** Fatura como a API devolve em JSON. */
export interface Invoice {
  month: string;
  status: InvoiceStatus;
  closingDate: string;
  dueDate: string;
  total: number;
  paidTotal: number;
  /** O que falta pagar, sem contar as previsões. */
  openTotal: number;
  payments: InvoicePayment[];
  items: InvoiceItem[];
}
