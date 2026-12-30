import { z } from "zod";
import { creditCardIdSchema } from "./credit-card";
import { dateStringSchema } from "./date";
import { transactionFormSchema } from "./transaction";

/** O que o valor informado representa em uma compra parcelada. */
export const PurchaseAmountType = {
  TOTAL: "TOTAL",
  INSTALLMENT: "INSTALLMENT",
} as const;
export type PurchaseAmountType =
  (typeof PurchaseAmountType)[keyof typeof PurchaseAmountType];

export const MAX_INSTALLMENTS = 120;

export const toCents = (amount: number) => Math.round(amount * 100);

/**
 * Divide o valor entre as parcelas, em reais. A sobra de centavos vai na
 * primeira.
 */
export const splitAmount = (total: number, installments: number) => {
  const cents = toCents(total);
  const base = Math.floor(cents / installments);
  const remainder = cents - base * installments;
  return Array.from(
    { length: installments },
    (_, index) => (index === 0 ? base + remainder : base) / 100,
  );
};

export const getInstallmentAmounts = ({
  amount,
  amountType,
  installments,
}: Pick<PurchaseForm, "amount" | "amountType" | "installments">) =>
  amountType === PurchaseAmountType.TOTAL
    ? splitAmount(amount, installments)
    : Array.from({ length: installments }, () => toCents(amount) / 100);

const purchaseSchema = transactionFormSchema
  .pick({ name: true, amount: true, category: true })
  .extend({
    creditCardId: creditCardIdSchema,
    /** Data da compra (`AAAA-MM-DD`), que define a primeira fatura. */
    date: dateStringSchema,
    installments: z
      .number({ error: "O número de parcelas é obrigatório." })
      .int({ error: "O número de parcelas deve ser inteiro." })
      .min(1, { error: "A compra deve ter pelo menos 1 parcela." })
      .max(MAX_INSTALLMENTS, {
        error: `A compra deve ter no máximo ${MAX_INSTALLMENTS} parcelas.`,
      }),
    amountType: z.enum(PurchaseAmountType),
  });
export type PurchaseForm = z.infer<typeof purchaseSchema>;

const hasNoEmptyInstallment = (purchase: PurchaseForm) =>
  getInstallmentAmounts(purchase).every((amount) => amount > 0);
const emptyInstallmentError = {
  error: "O valor é baixo demais para esse número de parcelas.",
  path: ["amount"],
};

export const purchaseFormSchema = purchaseSchema.refine(
  hasNoEmptyInstallment,
  emptyInstallmentError,
);

/** Parcelas atingidas por uma edição ou exclusão. As travadas nunca mudam. */
export const PurchaseScope = {
  ALL: "ALL",
  /** Só as que vêm depois da fatura aberta. */
  NEXT: "NEXT",
} as const;
export type PurchaseScope = (typeof PurchaseScope)[keyof typeof PurchaseScope];

export const purchaseScopeSchema = z.object({ scope: z.enum(PurchaseScope) });

export const updatePurchaseSchema = purchaseSchema
  .extend(purchaseScopeSchema.shape)
  .refine(hasNoEmptyInstallment, emptyInstallmentError);
export type UpdatePurchase = z.infer<typeof updatePurchaseSchema>;

export const purchaseIdSchema = z.cuid();
