import { z } from "zod";

/** Categorias que o sistema usa por conta própria. Podem mudar de nome. */
export const CategoryRole = {
  /** Já vem escolhida nos formulários. */
  DEFAULT: "DEFAULT",
  /** Só vale para depósitos e entra no lançamento das contas a receber. */
  REIMBURSEMENT: "REIMBURSEMENT",
  /** Entra nos depósitos e saques dos cofrinhos. Não vale para despesas. */
  PIGGY_BANK: "PIGGY_BANK",
} as const;
export type CategoryRole = (typeof CategoryRole)[keyof typeof CategoryRole];

/** As que entram sozinhas em algum lançamento precisam sempre existir. */
export const isCategoryDeletable = ({ role }: { role: CategoryRole | null }) =>
  role !== CategoryRole.REIMBURSEMENT && role !== CategoryRole.PIGGY_BANK;

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "O nome é obrigatório." })
    .max(40, { error: "O nome deve ter no máximo 40 caracteres." }),
});
export type CategoryForm = z.infer<typeof categoryFormSchema>;

export const categoryIdSchema = z.cuid({ error: "A categoria é obrigatória." });

/** Categoria como a API devolve em JSON. */
export interface Category {
  id: string;
  name: string;
  role: CategoryRole | null;
  /** Com lançamentos ou assinaturas, a categoria não pode ser excluída. */
  transactionsCount: number;
  subscriptionsCount: number;
}
