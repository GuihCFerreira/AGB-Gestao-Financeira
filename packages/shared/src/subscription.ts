import { z } from "zod";
import { type TransactionCategory, transactionFormSchema } from "./transaction";

export const subscriptionFormSchema = transactionFormSchema
  .pick({ name: true, amount: true, category: true })
  .extend({
    day: z
      .number({ error: "O dia da cobrança é obrigatório." })
      .int()
      .min(1, { error: "O dia deve ser entre 1 e 31." })
      .max(31, { error: "O dia deve ser entre 1 e 31." }),
    chargeToCreditCard: z.boolean(),
  });
export type SubscriptionForm = z.infer<typeof subscriptionFormSchema>;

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
  /** `null` enquanto a assinatura está ativa. */
  canceledAt: string | null;
  /** Lançamento do mês atual, ou `null` se ele não existir. */
  currentTransaction: { isLocked: boolean } | null;
}
