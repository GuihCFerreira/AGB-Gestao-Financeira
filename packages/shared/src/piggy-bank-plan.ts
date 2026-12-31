import { z } from "zod";
import {
  addMonths,
  dateStringSchema,
  getChargeDate,
  getCurrentPeriod,
  getToday,
  referenceMonthSchema,
  toDateString,
  toReferenceMonth,
} from "./date";
import { toCents } from "./money";
import type { PiggyBankPlanTracking } from "./piggy-bank-progress";
import { transactionFormSchema } from "./transaction";

export const PiggyBankPlanModel = {
  EQUAL: "EQUAL",
  GRADUAL: "GRADUAL",
  PLATEAU: "PLATEAU",
} as const;
export type PiggyBankPlanModel =
  (typeof PiggyBankPlanModel)[keyof typeof PiggyBankPlanModel];
export const PIGGY_BANK_PLAN_MODELS = Object.values(PiggyBankPlanModel);

export const PIGGY_BANK_PLAN_MODEL_LABELS: Record<PiggyBankPlanModel, string> =
  {
    EQUAL: "Igual",
    GRADUAL: "Crescente gradual",
    PLATEAU: "Crescente com patamar",
  };

const MIN_MONTHS: Record<PiggyBankPlanModel, number> = {
  EQUAL: 1,
  GRADUAL: 2,
  PLATEAU: 4,
};
export const MAX_PLAN_MONTHS = 120;

/** Gerações com IA por ciclo, que começa na primeira e dura uma semana. */
export const AI_PLANS_PER_CYCLE = 3;
export const AI_PLAN_CYCLE_HOURS = 7 * 24;

export interface AiPlanQuota {
  remaining: number;
  /** Quando a cota volta inteira, ou `null` se nenhuma foi usada no ciclo. */
  renewsAt: string | null;
}

/** Quantos meses há de um `AAAA-MM` até outro, contando os dois. */
export const countMonths = (startMonth: string, endMonth: string) => {
  const [startYear, start] = startMonth.split("-").map(Number);
  const [endYear, end] = endMonth.split("-").map(Number);
  return (endYear! - startYear!) * 12 + end! - start! + 1;
};

/** Último dia do último mês de um plano que dura `months` meses. */
export const getPlanEndDate = (startMonth: string, months: number) =>
  toDateString(getChargeDate(addMonths(startMonth, months - 1), 31));

/** Um plano pode começar no mês atual ou no próximo. */
export const getPlanStartMonths = (now = new Date()) => {
  const currentMonth = toReferenceMonth(getCurrentPeriod(now));
  return [currentMonth, addMonths(currentMonth, 1)] as const;
};

export const piggyBankPlanFormSchema = z
  .object({
    /** `AAAA-MM` */
    startMonth: referenceMonthSchema.refine(
      (month) => getPlanStartMonths().includes(month),
      { error: "O plano deve começar neste mês ou no próximo." },
    ),
    /** `AAAA-MM-DD`. O mês dela é o último do plano. */
    endDate: dateStringSchema.refine((date) => date >= getToday(), {
      error: "A data máxima já passou.",
    }),
    /** O máximo que dá para guardar por mês. */
    monthlyCeiling: transactionFormSchema.shape.amount.nullable(),
  })
  .superRefine(({ startMonth, endDate }, context) => {
    const months = countMonths(startMonth, endDate.slice(0, 7));
    if (months >= 1 && months <= MAX_PLAN_MONTHS) return;
    context.addIssue({
      code: "custom",
      path: ["endDate"],
      message:
        months < 1
          ? "A data máxima deve ser a partir do mês de início."
          : `O plano pode ter até ${MAX_PLAN_MONTHS} meses.`,
    });
  });
export type PiggyBankPlanForm = z.infer<typeof piggyBankPlanFormSchema>;

export const piggyBankPlanIdSchema = z.cuid();

/**
 * `ACTIVE` é o plano em uso e `OPTION`, um dos últimos gerados, que ainda pode
 * ser escolhido. Os outros ficam só para consulta.
 */
export type PiggyBankPlanStatus = "ACTIVE" | "OPTION" | "OTHER";

/** Plano como a API devolve em JSON. */
export interface PiggyBankPlan {
  id: string;
  model: PiggyBankPlanModel;
  status: PiggyBankPlanStatus;
  startMonth: string;
  endDate: string;
  monthlyCeiling: number | null;
  /** Valor previsto de cada mês, a partir de `startMonth`. */
  amounts: number[];
  /** Vazio quando os valores foram calculados sem a IA. */
  texts: PiggyBankPlanTexts | null;
  createdAt: string;
  /** Só existe no plano ativo. */
  tracking: PiggyBankPlanTracking | null;
}

export interface PiggyBankPlanTexts {
  summary: string;
  strength: string;
  caution: string;
}

/** O que um plano precisa cumprir. Os valores são em centavos inteiros. */
export interface PlanGoal {
  total: number;
  months: number;
  ceiling: number | null;
}

/** Quanto falta guardar até a meta, em centavos. */
export const getPlanTotal = ({
  targetAmount,
  depositedTotal,
}: {
  targetAmount: number | null;
  depositedTotal: number;
}) =>
  targetAmount
    ? Math.max(0, toCents(targetAmount) - toCents(depositedTotal))
    : 0;

export const toPlanGoal = (
  total: number,
  { startMonth, endDate, monthlyCeiling }: PiggyBankPlanForm,
): PlanGoal => ({
  total,
  months: countMonths(startMonth, endDate.slice(0, 7)),
  ceiling: monthlyCeiling === null ? null : toCents(monthlyCeiling),
});

/** Se guardar o teto todos os meses já não basta. */
export const isCeilingTooLow = ({ total, months, ceiling }: PlanGoal) =>
  ceiling !== null && ceiling * months < total;

const sum = (amounts: number[]) =>
  amounts.reduce((total, amount) => total + amount, 0);

const formatCents = (cents: number) =>
  `${cents} centavos (R$ ${(cents / 100).toFixed(2)})`;

/** Passos preferidos nos modelos crescentes, de R$ 10 até um centavo. */
const UNITS = [1000, 500, 100, 10, 1];

/** O que há de errado no formato do modelo, ou `null`. */
const getShapeProblem = (model: PiggyBankPlanModel, amounts: number[]) => {
  const last = amounts.at(-1)!;
  if (model === PiggyBankPlanModel.EQUAL) {
    const first = amounts[0]!;
    if (amounts.slice(0, -1).some((amount) => amount !== first)) {
      return "todos os meses, menos o último, devem ter o mesmo valor";
    }
    return Math.abs(last - first) > amounts.length
      ? "o último mês só pode variar o necessário para fechar os centavos"
      : null;
  }
  if (model === PiggyBankPlanModel.GRADUAL) {
    const steps = amounts
      .slice(1)
      .map((amount, index) => amount - amounts[index]!);
    if (steps.some((step) => step <= 0)) {
      return "cada mês deve ser maior que o anterior";
    }
    // O último mês fecha o total, mas não pode ficar com quase tudo.
    const largestStep = Math.max(...steps.slice(0, -1));
    return steps.length > 1 && steps.at(-1)! > 2 * largestStep + UNITS[0]!
      ? "o aumento do último mês é muito maior que os outros"
      : null;
  }
  const plateauStart = amounts.findLastIndex((amount) => amount !== last) + 1;
  const ramp = amounts.slice(0, plateauStart);
  if ((amounts.length - plateauStart) * 2 < amounts.length) {
    return "o valor final deve se repetir, sempre igual, por pelo menos metade dos meses";
  }
  if (ramp.some((amount, index) => amount > (ramp[index + 1] ?? last))) {
    return "nenhum mês pode ser menor que o anterior";
  }
  return ramp.length < 2 || ramp[0] === ramp.at(-1)
    ? "deve haver pelo menos um mês de transição, entre o valor inicial e o final"
    : null;
};

/**
 * O que impede um plano de ser usado, ou `null` se ele está certo. É por aqui
 * que passa tudo o que a IA responde.
 */
export const getPlanProblem = (
  model: PiggyBankPlanModel,
  amounts: number[],
  { total, months, ceiling }: PlanGoal,
) => {
  if (amounts.length !== months) {
    return `deve ter ${months} valores, mas tem ${amounts.length}`;
  }
  if (!amounts.every((amount) => Number.isSafeInteger(amount) && amount > 0)) {
    return "todos os valores devem ser inteiros, em centavos, e maiores que zero";
  }
  if (ceiling !== null && Math.max(...amounts) > ceiling) {
    return `nenhum mês pode passar do teto de ${formatCents(ceiling)}`;
  }
  const actualTotal = sum(amounts);
  if (actualTotal !== total) {
    return `a soma deve ser ${formatCents(total)}, mas é ${formatCents(actualTotal)}`;
  }
  return getShapeProblem(model, amounts);
};

const range = (length: number) => Array.from({ length }, (_, index) => index);
const replaceAt = (amounts: number[], position: number, amount: number) =>
  amounts.map((current, index) => (index === position ? amount : current));
const floorTo = (value: number, unit: number) =>
  Math.floor(value / unit) * unit;

function* getEqualCandidates({ total, months }: PlanGoal) {
  const average = total / months;
  for (const amount of [
    Math.round(average),
    Math.ceil(average),
    Math.floor(average),
  ]) {
    yield [
      ...range(months - 1).map(() => amount),
      total - amount * (months - 1),
    ];
  }
}

/** Sobe um valor fixo por mês, a partir de cerca de um terço da média. */
function* getGradualCandidates({ total, months, ceiling }: PlanGoal) {
  const average = total / months;
  const growth = Math.min(
    (average * 4) / 3,
    2 * ((ceiling ?? total) - average),
  );
  for (const unit of UNITS) {
    const largestStep = floorTo(growth / (months - 1), unit);
    const steps = [0, 1, 2].map((index) => largestStep - index * unit);
    for (const step of new Set([...steps, unit])) {
      if (step < unit) continue;
      const first = floorTo(
        (total - (step * months * (months - 1)) / 2) / months,
        unit,
      );
      const amounts = range(months).map((index) => first + index * step);
      const rest = total - sum(amounts);
      if (rest <= step) {
        yield replaceAt(amounts, months - 1, amounts.at(-1)! + rest);
      }
      // Uma sobra maior é repartida, para o último mês não dar um salto.
      const extraMonths = Math.floor(rest / unit);
      const spread = amounts.map((amount, index) =>
        index >= months - extraMonths ? amount + unit : amount,
      );
      yield replaceAt(spread, months - 1, spread.at(-1)! + (rest % unit));
    }
  }
}

/**
 * Sobe a partir de cerca de metade do patamar. O patamar fica todo igual, então
 * o que falta para fechar o total sai dos primeiros meses.
 */
function* getPlateauCandidates({ total, months, ceiling }: PlanGoal) {
  const longestRamp = Math.floor(months / 2);
  for (const unit of UNITS) {
    for (const ramp of range(longestRamp - 1).map((i) => longestRamp - i)) {
      const ideal = total / (months - (ramp + 1) / 4);
      const rounded = Math.round(ideal / unit) * unit;
      const limit = floorTo(ceiling ?? total, unit);
      for (const plateau of new Set(
        [rounded, rounded + unit, rounded - unit].map((amount) =>
          Math.min(amount, limit),
        ),
      )) {
        const discount = plateau * months - total;
        const weight = (ramp * (ramp + 1)) / 2;
        const step = floorTo(discount / weight, unit);
        if (step < unit) continue;
        const rest = discount - step * weight;
        const extraUnits = Math.floor(rest / unit);
        const amounts = range(months).map((index) => {
          if (index >= ramp) return plateau;
          const units =
            Math.floor(extraUnits / ramp) + (index < extraUnits % ramp ? 1 : 0);
          return plateau - step * (ramp - index) - units * unit;
        });
        yield replaceAt(amounts, 0, amounts[0]! - (rest % unit));
      }
    }
  }
}

const CANDIDATES = {
  EQUAL: getEqualCandidates,
  GRADUAL: getGradualCandidates,
  PLATEAU: getPlateauCandidates,
};

/** Valores de um modelo calculados sem a IA, ou `null` se ele não couber. */
export const calculatePlan = (model: PiggyBankPlanModel, goal: PlanGoal) => {
  if (goal.months < MIN_MONTHS[model]) return null;
  for (const amounts of CANDIDATES[model](goal)) {
    if (getPlanProblem(model, amounts, goal) === null) return amounts;
  }
  return null;
};

/** Por que um modelo não pode ser oferecido, ou `null` se ele pode. */
export const getModelObstacle = (model: PiggyBankPlanModel, goal: PlanGoal) => {
  if (goal.months < MIN_MONTHS[model]) {
    return `precisa de pelo menos ${MIN_MONTHS[model]} meses`;
  }
  if (calculatePlan(model, goal)) return null;
  return goal.ceiling !== null &&
    calculatePlan(model, { ...goal, ceiling: null })
    ? "não cabe no teto mensal"
    : "o valor é baixo demais para esse prazo";
};
