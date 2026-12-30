import { z } from "zod";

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

/** Validação do formulário no frontend, onde a data é um `Date`. */
export const transactionFormSchema = z.object({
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
});
export type TransactionForm = z.infer<typeof transactionFormSchema>;

/** Validação do corpo da requisição na API, onde a data chega como ISO 8601. */
export const transactionBodySchema = transactionFormSchema.extend({
  date: z.iso.datetime().transform((value) => new Date(value)),
});
export type TransactionBody = z.infer<typeof transactionBodySchema>;

export const transactionIdSchema = z.cuid();

/** Transação como a API devolve em JSON. */
export interface Transaction {
  id: string;
  name: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: TransactionPaymentMethod;
  date: string;
  /** Se a data ainda não chegou. Vira `false` sozinho quando ela chega. */
  isPlanned: boolean;
  /** Preenchidos nos itens de cartão, que só mudam pela tela de Cartões. */
  creditCardId: string | null;
  invoiceMonth: string | null;
  createdAt: string;
  updatedAt: string;
}
