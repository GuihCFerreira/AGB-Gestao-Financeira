import { z } from "zod";
import { creditCardIdSchema, daySchema } from "./credit-card";
import {
  dateStringSchema,
  getChargeDate,
  getPreviousReferenceMonth,
  startOfDay,
} from "./date";
import { type TransactionCategory, transactionFormSchema } from "./transaction";

export const subscriptionFormSchema = transactionFormSchema
  .pick({ name: true, amount: true, category: true })
  .extend({
    day: daySchema,
    chargeToCreditCard: z.boolean(),
    /** Só pode faltar, com `chargeToCreditCard`, se ainda não há cartões. */
    creditCardId: creditCardIdSchema.nullable(),
    /** Último dia em que pode haver cobrança (`AAAA-MM-DD`), se houver fim. */
    endDate: dateStringSchema.nullable(),
  });
export type SubscriptionForm = z.infer<typeof subscriptionFormSchema>;

type ChargeRule = Pick<SubscriptionForm, "day" | "endDate">;

/** Se a cobrança do mês (`AAAA-MM`) cai até a data final da assinatura. */
export const isChargedIn = (
  referenceMonth: string,
  { day, endDate }: ChargeRule,
) => !endDate || getChargeDate(referenceMonth, day) <= startOfDay(endDate);

/** Data da última cobrança, ou `null` se a assinatura não tem data final. */
export const getLastChargeDate = ({ day, endDate }: ChargeRule) => {
  if (!endDate) return null;
  const endMonth = endDate.slice(0, 7);
  return getChargeDate(
    isChargedIn(endMonth, { day, endDate })
      ? endMonth
      : getPreviousReferenceMonth(endMonth),
    day,
  );
};

/** Meses atingidos por uma edição ou um cancelamento. */
export const SubscriptionScope = {
  CURRENT: "CURRENT",
  CURRENT_AND_NEXT: "CURRENT_AND_NEXT",
  NEXT: "NEXT",
} as const;
export type SubscriptionScope =
  (typeof SubscriptionScope)[keyof typeof SubscriptionScope];

export const updateSubscriptionSchema = subscriptionFormSchema.extend({
  scope: z.enum(SubscriptionScope),
});
export type UpdateSubscription = z.infer<typeof updateSubscriptionSchema>;

export const cancelSubscriptionSchema = z.object({
  scope: z.enum(SubscriptionScope).exclude(["CURRENT"]),
});
export type CancelSubscription = z.infer<typeof cancelSubscriptionSchema>;

export const subscriptionIdSchema = z.cuid();

/** Assinatura como a API devolve em JSON. */
export interface Subscription {
  id: string;
  name: string;
  amount: number;
  day: number;
  category: TransactionCategory;
  chargeToCreditCard: boolean;
  creditCardId: string | null;
  /** Último dia em que pode haver cobrança (`AAAA-MM-DD`), se houver fim. */
  endDate: string | null;
  /** Se a data final já passou. */
  isEnded: boolean;
  /** `null` enquanto a assinatura está ativa. */
  canceledAt: string | null;
  /** Lançamento do mês atual (no cartão, da fatura aberta), ou `null` se ele não existir. */
  currentTransaction: { isLocked: boolean } | null;
}
