import { z } from "zod";
import { getToday, toDateString } from "./date";

// Espelham os enums do schema do Prisma (apps/api/prisma/schema.prisma).
export const TransactionType = {
  DEPOSIT: "DEPOSIT",
  EXPENSE: "EXPENSE",
  INVESTMENT: "INVESTMENT",
} as const;
export type TransactionType =
  (typeof TransactionType)[keyof typeof TransactionType];

export const TransactionCategory = {
  HOUSING: "HOUSING",
  TRANSPORTATION: "TRANSPORTATION",
  FOOD: "FOOD",
  ENTERTAINMENT: "ENTERTAINMENT",
  HEALTH: "HEALTH",
  UTILITY: "UTILITY",
  SALARY: "SALARY",
  REIMBURSEMENT: "REIMBURSEMENT",
  EDUCATION: "EDUCATION",
  OTHER: "OTHER",
} as const;
export type TransactionCategory =
  (typeof TransactionCategory)[keyof typeof TransactionCategory];

export const TransactionPaymentMethod = {
  CREDIT_CARD: "CREDIT_CARD",
  DEBIT_CARD: "DEBIT_CARD",
  BANK_TRANSFER: "BANK_TRANSFER",
  BANK_SLIP: "BANK_SLIP",
  CASH: "CASH",
  PIX: "PIX",
  OTHER: "OTHER",
} as const;
export type TransactionPaymentMethod =
  (typeof TransactionPaymentMethod)[keyof typeof TransactionPaymentMethod];

/** Reembolso é dinheiro que volta, então só vale para depósitos. */
export const isCategoryAllowed = (
  category: TransactionCategory,
  type: TransactionType,
) =>
  category !== TransactionCategory.REIMBURSEMENT ||
  type === TransactionType.DEPOSIT;

const categoryError = { error: "Essa categoria só vale para depósitos." };

const transactionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "O nome é obrigatório." })
    .max(255, { error: "O nome deve ter no máximo 255 caracteres." }),
  amount: z
    .number({ error: "O valor é obrigatório." })
    .positive({ error: "O valor deve ser positivo." })
    .max(99_999_999.99, { error: "O valor é alto demais." }),
  type: z.enum(TransactionType, { error: "O tipo é obrigatório." }),
  category: z.enum(TransactionCategory, {
    error: "A categoria é obrigatória.",
  }),
  paymentMethod: z.enum(TransactionPaymentMethod, {
    error: "O método de pagamento é obrigatório.",
  }),
  date: z.date({ error: "A data é obrigatória." }),
  /** Se já foi paga. Não dá para desfazer. Só vale para despesas. */
  isSettled: z.boolean(),
});

const hasAllowedCategory = ({
  category,
  type,
}: Pick<z.infer<typeof transactionSchema>, "category" | "type">) =>
  isCategoryAllowed(category, type);

/** Validação do formulário no frontend, onde a data é um `Date`. */
export const transactionFormSchema = transactionSchema.refine(
  hasAllowedCategory,
  { ...categoryError, path: ["category"] },
);
export type TransactionForm = z.infer<typeof transactionFormSchema>;

/** Validação do corpo da requisição na API, onde a data chega como ISO 8601. */
export const transactionBodySchema = transactionSchema
  .extend({ date: z.iso.datetime().transform((value) => new Date(value)) })
  .refine(hasAllowedCategory, { ...categoryError, path: ["category"] });
export type TransactionBody = z.infer<typeof transactionBodySchema>;

/** Campos em comum das compras no cartão e das assinaturas. */
export const expenseFieldsSchema = transactionSchema
  .pick({ name: true, amount: true })
  .extend({
    category: transactionSchema.shape.category.refine(
      (category) => isCategoryAllowed(category, TransactionType.EXPENSE),
      categoryError,
    ),
  });

export const transactionIdSchema = z.cuid();

/**
 * Dia (`AAAA-MM-DD`) em que uma transação entra no saldo real, ou `null` se ela
 * ainda está em aberto. Depósitos e investimentos entram sempre, na própria
 * data. Uma despesa entra depois de paga: na própria data ou, se for antes, no
 * dia em que foi marcada.
 */
export const getSettledOn = (
  {
    type,
    date,
    isSettled,
  }: Pick<TransactionForm, "type" | "date" | "isSettled">,
  previousSettledOn: string | null = null,
  now = new Date(),
) => {
  const transactionDate = toDateString(date);
  if (type !== TransactionType.EXPENSE) return transactionDate;
  if (!isSettled && !previousSettledOn) return null;
  const settledOn = previousSettledOn ?? getToday(now);
  return transactionDate < settledOn ? transactionDate : settledOn;
};

/** Transação como a API devolve em JSON. */
export interface Transaction {
  id: string;
  name: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: TransactionPaymentMethod;
  date: string;
  /** Se já foi paga. Depósitos e investimentos nunca ficam em aberto. */
  isSettled: boolean;
  /** Preenchidos nos itens de cartão, que só mudam pela tela de Cartões. */
  creditCardId: string | null;
  invoiceMonth: string | null;
  /** Conta a receber que gerou este depósito. Só muda pela tela A receber. */
  receivableId: string | null;
  createdAt: string;
  updatedAt: string;
}
