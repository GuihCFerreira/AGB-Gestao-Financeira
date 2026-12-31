import { z } from "zod";
import {
  addMonths,
  dateStringSchema,
  getChargeDate,
  getToday,
  pastDateSchema,
  startOfDay,
} from "./date";
import { toCents } from "./money";
import type { AiPlanQuota, PiggyBankPlan } from "./piggy-bank-plan";
import { type Transaction, transactionFormSchema } from "./transaction";

export const piggyBankIdSchema = z.cuid({ error: "Escolha um cofrinho." });

export const piggyBankFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "O nome é obrigatório." })
    .max(60, { error: "O nome deve ter no máximo 60 caracteres." }),
  targetAmount: transactionFormSchema.shape.amount.nullable(),
  /** `AAAA-MM-DD` */
  endDate: dateStringSchema.nullable(),
});
export type PiggyBankForm = z.infer<typeof piggyBankFormSchema>;

/** Um depósito ou um saque feito no cofrinho. */
export const piggyBankEntryFormSchema = z.object({
  amount: transactionFormSchema.shape.amount,
  date: pastDateSchema,
});
export type PiggyBankEntryForm = z.infer<typeof piggyBankEntryFormSchema>;

/** Cofrinho de um investimento, ou `null` para deixá-lo sem nenhum. */
export const movePiggyBankSchema = z.object({
  piggyBankId: piggyBankIdSchema.nullable(),
});
export type MovePiggyBank = z.infer<typeof movePiggyBankSchema>;

/** Nome dos lançamentos criados pelo cofrinho. O do saque é sempre este. */
export const getPiggyBankDepositName = (name: string) =>
  `Depósito no cofrinho: ${name}`;
export const getPiggyBankWithdrawalName = (name: string) =>
  `Saque do cofrinho: ${name}`;

/** Cofrinho como a API devolve em JSON. */
export interface PiggyBank {
  id: string;
  name: string;
  targetAmount: number | null;
  /** `AAAA-MM-DD` */
  endDate: string | null;
  isArchived: boolean;
  /** Com um plano ativo, a meta e a data final não podem mudar. */
  hasActivePlan: boolean;
  /** Soma dos depósitos. Não diminui com os saques e é a base da meta. */
  depositedTotal: number;
  withdrawnTotal: number;
  /** Depósitos menos saques. */
  available: number;
}

export interface PiggyBankDetails extends PiggyBank {
  /** Investimentos (depósitos) e depósitos (saques), do mais recente ao mais antigo. */
  transactions: Transaction[];
  /** Do mais recente ao mais antigo. */
  plans: PiggyBankPlan[];
  /** Vazio quando a IA não está configurada na API. */
  planQuota: AiPlanQuota | null;
}

/** O total guardado é sempre a soma das outras duas partes. */
export interface PiggyBankSummary {
  savedTotal: number;
  piggyBanksTotal: number;
  unassignedTotal: number;
  /** Investimentos sem cofrinho, do mais recente ao mais antigo. */
  unassigned: Transaction[];
}

/**
 * Situação da meta, ou `null` sem um valor de meta. Conta tudo o que já foi
 * depositado, então um saque não desfaz a conclusão.
 */
export const getPiggyBankProgress = ({
  targetAmount,
  depositedTotal,
}: Pick<PiggyBank, "targetAmount" | "depositedTotal">) => {
  if (!targetAmount) return null;
  const target = toCents(targetAmount);
  const deposited = toCents(depositedTotal);
  return {
    // Para baixo, para só mostrar 100% com a meta completa.
    percentage: Math.floor((deposited * 100) / target),
    missing: Math.max(0, target - deposited) / 100,
    isCompleted: deposited >= target,
  };
};

export interface PiggyBankSort {
  id: "createdAt" | "name" | "available" | "progress" | "endDate";
  desc: boolean;
}

const nameCollator = new Intl.Collator("pt-BR", { numeric: true });

const piggyBankComparers = {
  name: (a, b) => nameCollator.compare(a.name, b.name),
  available: (a, b) => a.available - b.available,
  progress: (a, b) =>
    a.depositedTotal / a.targetAmount! - b.depositedTotal / b.targetAmount!,
  endDate: (a, b) => a.endDate!.localeCompare(b.endDate!),
} satisfies Record<string, (a: PiggyBank, b: PiggyBank) => number>;

/**
 * Ordena os cofrinhos, que a API devolve do mais novo ao mais antigo. Os que
 * não têm a meta ou a data final comparada ficam no fim nas duas direções.
 */
export const sortPiggyBanks = (
  piggyBanks: PiggyBank[],
  { id, desc }: PiggyBankSort,
) => {
  if (id === "createdAt") return desc ? piggyBanks : [...piggyBanks].reverse();
  const isMissing = (piggyBank: PiggyBank) =>
    (id === "progress" && !piggyBank.targetAmount) ||
    (id === "endDate" && !piggyBank.endDate);
  const compare = piggyBankComparers[id];
  return [
    ...piggyBanks
      .filter((piggyBank) => !isMissing(piggyBank))
      .sort((a, b) => (desc ? compare(b, a) : compare(a, b))),
    ...piggyBanks.filter(isMissing),
  ];
};

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const formatCount = (count: number, singular: string, plural: string) =>
  count > 0 ? [`${count} ${count === 1 ? singular : plural}`] : [];

/** Tempo até a data final, pelo calendário, como "11 meses e 14 dias". */
export const getTimeLeft = (endDate: string, now = new Date()) => {
  const today = getToday(now);
  if (endDate === today) return "termina hoje";
  if (endDate < today) return "prazo encerrado";

  const end = startOfDay(endDate);
  const [startMonth, endMonth] = [today.slice(0, 7), endDate.slice(0, 7)];
  const day = Number(today.slice(8));
  /** O mesmo dia, meses depois. Nos meses curtos, vale o último dia. */
  const getDateAfter = (months: number) =>
    getChargeDate(addMonths(startMonth, months), day);
  const [startYear, startIndex] = startMonth.split("-").map(Number);
  const [endYear, endIndex] = endMonth.split("-").map(Number);
  let months = (endYear! - startYear!) * 12 + endIndex! - startIndex!;
  if (getDateAfter(months) > end) months -= 1;
  const days = Math.round(
    (end.getTime() - getDateAfter(months).getTime()) / DAY_IN_MS,
  );
  return [
    ...formatCount(months, "mês", "meses"),
    ...formatCount(days, "dia", "dias"),
  ].join(" e ");
};
