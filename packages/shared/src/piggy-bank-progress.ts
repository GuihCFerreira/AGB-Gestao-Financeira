import { z } from "zod";
import { addMonths, pastDateSchema, referenceMonthSchema } from "./date";
import { sumMoney, toCents } from "./money";
import type { PiggyBankPlan } from "./piggy-bank-plan";

/** Um depósito feito com o plano ativo, ou um mês confirmado sem guardar nada. */
export interface PiggyBankPlanEntry {
  id: number;
  /** Mês confirmado, ou `null` se foi um depósito extra. */
  month: string | null;
  amount: number;
  /** Escolha feita quando faltou dinheiro no mês. */
  distributes: boolean;
}

/** O que aconteceu desde a escolha do plano. */
export interface PiggyBankPlanTracking {
  /** Na ordem em que foram registrados. */
  entries: PiggyBankPlanEntry[];
  /**
   * Quanto mudou, em edições e exclusões, o total que já estava guardado antes
   * do plano.
   */
  previousChange: number;
}

export const confirmPlanMonthSchema = z.object({
  month: referenceMonthSchema,
  /** Zero registra que nada foi guardado no mês. */
  amount: z
    .number({ error: "O valor é obrigatório." })
    .min(0, { error: "O valor não pode ser negativo." })
    .max(99_999_999.99, { error: "O valor é alto demais." }),
  date: pastDateSchema,
  /** O que fazer com a falta, ou `null` se não houve o que escolher. */
  distributes: z.boolean().nullable(),
});
export type ConfirmPlanMonth = z.infer<typeof confirmPlanMonthSchema>;

export interface PlanMonth {
  month: string;
  /** Valor previsto agora, já com as faltas distribuídas para ele. */
  planned: number;
  /** Vazio enquanto não for confirmado. */
  deposited: number | null;
  /** `DISMISSED` é o mês que sobrou depois de a meta ser alcançada. */
  status: "PENDING" | "CONFIRMED" | "DISMISSED";
  entryId: number | null;
}

export interface PlanProgress {
  months: PlanMonth[];
  /** O pendente mais antigo, o único que pode ser confirmado. */
  nextMonth: PlanMonth | null;
  extras: { total: number; used: number; available: number };
  /** Faltas que nem os extras cobriram nem foram distribuídas. */
  openAmount: number;
  /** Quanto falta para a meta. */
  missing: number;
}

type TrackedPlan = Pick<PiggyBankPlan, "startMonth" | "amounts"> & {
  tracking: PiggyBankPlanTracking;
};

/**
 * Situação do plano, refeita a partir do que aconteceu, na ordem. Nada disso
 * fica salvo, então editar ou excluir um depósito sempre recalcula tudo. A
 * conta que fecha, enquanto a meta não é alcançada:
 *
 *     guardado + meses pendentes + valor em aberto − extras disponíveis = meta
 */
export const getPlanProgress = ({
  startMonth,
  amounts,
  tracking,
}: TrackedPlan): PlanProgress => {
  const months = amounts.map((amount, index) => ({
    month: addMonths(startMonth, index),
    planned: toCents(amount),
    entry: null as { id: number; amount: number } | null,
  }));
  const extras = { total: 0, used: 0 };
  let open = 0;

  const useExtras = (needed: number) => {
    const used = Math.min(needed, extras.total - extras.used);
    extras.used += used;
    return used;
  };
  const addExtra = (amount: number) => {
    extras.total += amount;
    open -= useExtras(open);
  };
  const addShortage = (shortage: number, distributes: boolean) => {
    const rest = shortage - useExtras(shortage);
    const pending = months.filter(({ entry }) => !entry);
    if (!distributes || pending.length === 0) {
      open += rest;
      return;
    }
    const share = Math.floor(rest / pending.length);
    for (const month of pending) month.planned += share;
    // A sobra de centavos vai no último.
    pending.at(-1)!.planned += rest - share * pending.length;
  };

  const previousChange = toCents(tracking.previousChange);
  if (previousChange > 0) addExtra(previousChange);
  else addShortage(-previousChange, false);

  for (const { id, month: name, distributes, ...entry } of tracking.entries) {
    const amount = toCents(entry.amount);
    const month = months.find((item) => item.month === name && !item.entry);
    if (!month) {
      addExtra(amount);
      continue;
    }
    month.entry = { id, amount };
    if (amount >= month.planned) addExtra(amount - month.planned);
    else addShortage(month.planned - amount, distributes);
  }

  const pendingTotal = months.reduce(
    (total, { entry, planned }) => (entry ? total : total + planned),
    0,
  );
  const available = extras.total - extras.used;
  const missing = Math.max(0, pendingTotal + open - available);
  const result = months.map(({ month, planned, entry }): PlanMonth => ({
    month,
    planned: planned / 100,
    deposited: entry && entry.amount / 100,
    status: entry ? "CONFIRMED" : missing > 0 ? "PENDING" : "DISMISSED",
    entryId: entry && entry.id,
  }));
  return {
    months: result,
    nextMonth: result.find(({ status }) => status === "PENDING") ?? null,
    extras: {
      total: extras.total / 100,
      used: extras.used / 100,
      available: available / 100,
    },
    openAmount: open / 100,
    missing: missing / 100,
  };
};

/** O que acontece se o próximo mês for confirmado com um valor. */
export const simulateConfirmation = (plan: TrackedPlan, amount: number) => {
  const before = getPlanProgress(plan);
  const getAfter = (distributes: boolean) =>
    getPlanProgress({
      ...plan,
      tracking: {
        ...plan.tracking,
        entries: [
          ...plan.tracking.entries,
          { id: 0, month: before.nextMonth!.month, amount, distributes },
        ],
      },
    });
  const kept = getAfter(false);
  return {
    /** Falta que os extras não cobrem. Se for zero, não há o que escolher. */
    shortage: Math.max(0, sumMoney([kept.openAmount, -before.openAmount])),
    /** Quanto dos extras é usado para cobrir a falta deste mês. */
    usedExtras:
      amount < before.nextMonth!.planned
        ? sumMoney([kept.extras.used, -before.extras.used])
        : 0,
    /** No último mês não há para onde distribuir. */
    canDistribute: kept.nextMonth !== null,
    kept,
    distributed: getAfter(true),
  };
};
