import { describe, expect, it } from "vitest";
import {
  calculatePlan,
  countMonths,
  getModelObstacle,
  getPlanEndDate,
  getPlanProblem,
  getPlanStartMonths,
  isCeilingTooLow,
  PIGGY_BANK_PLAN_MODELS,
  type PiggyBankPlanModel,
  piggyBankPlanFormSchema,
  type PlanGoal,
} from "./piggy-bank-plan";

const createGoal = (
  total: number,
  months: number,
  ceiling: number | null = null,
): PlanGoal => ({ total, months, ceiling });
const toCentsList = (amounts: number[]) =>
  amounts.map((amount) => Math.round(amount * 100));
const repeat = (length: number, amount: number) =>
  Array.from({ length }, () => amount);

const GOAL = createGoal(500_000, 12);
const EXAMPLES: Record<PiggyBankPlanModel, number[]> = {
  EQUAL: toCentsList([...repeat(11, 416.67), 416.63]),
  GRADUAL: toCentsList([
    140, 190, 240, 290, 340, 390, 440, 490, 540, 590, 640, 710,
  ]),
  PLATEAU: toCentsList([250, 250, 350, 350, 400, 400, ...repeat(6, 500)]),
};

describe("getPlanProblem", () => {
  it.each(PIGGY_BANK_PLAN_MODELS)("aceita o exemplo da task: %s", (model) => {
    expect(getPlanProblem(model, EXAMPLES[model], GOAL)).toBeNull();
  });

  it.each<[string, PiggyBankPlanModel, number[], PlanGoal, RegExp]>([
    [
      "meses a menos",
      "EQUAL",
      repeat(11, 1000),
      GOAL,
      /12 valores, mas tem 11/,
    ],
    ["soma errada", "EQUAL", repeat(12, 41_667), GOAL, /soma.*500000.*500004/],
    ["zero", "GRADUAL", [0, 100], createGoal(100, 2), /maiores que zero/],
    ["negativo", "GRADUAL", [-50, 150], createGoal(100, 2), /maiores que zero/],
    ["fração", "GRADUAL", [49.5, 50.5], createGoal(100, 2), /inteiros/],
    [
      "acima do teto",
      "GRADUAL",
      EXAMPLES.GRADUAL,
      { ...GOAL, ceiling: 70_000 },
      /teto/,
    ],
    [
      "igual com meses diferentes",
      "EQUAL",
      [100, 101, 99],
      createGoal(300, 3),
      /mesmo valor/,
    ],
    [
      "igual com salto no fim",
      "EQUAL",
      [100, 100, 400],
      createGoal(600, 3),
      /centavos/,
    ],
    [
      "gradual que repete",
      "GRADUAL",
      [100, 100, 200],
      createGoal(400, 3),
      /maior que o anterior/,
    ],
    [
      "gradual com salto no fim",
      "GRADUAL",
      [3000, 6000, 9000, 60_000],
      createGoal(78_000, 4),
      /último mês/,
    ],
    [
      "patamar curto",
      "PLATEAU",
      [100, 200, 300, 400],
      createGoal(1000, 4),
      /metade/,
    ],
    [
      "patamar que muda no fim",
      "PLATEAU",
      [100, 200, 300, 300, 300, 301],
      createGoal(1501, 6),
      /metade/,
    ],
    [
      "patamar sem transição",
      "PLATEAU",
      [100, 300, 300, 300],
      createGoal(1000, 4),
      /transição/,
    ],
    [
      "patamar com início repetido e sem transição",
      "PLATEAU",
      [100, 100, 300, 300],
      createGoal(800, 4),
      /transição/,
    ],
    [
      "patamar que desce",
      "PLATEAU",
      [200, 100, 300, 300],
      createGoal(900, 4),
      /menor que o anterior/,
    ],
    [
      "patamar que começa acima",
      "PLATEAU",
      [100, 400, 300, 300],
      createGoal(1100, 4),
      /menor que o anterior/,
    ],
  ])("recusa %s", (_name, model, amounts, goal, problem) => {
    expect(getPlanProblem(model, amounts, goal)).toMatch(problem);
  });
});

describe("calculatePlan", () => {
  it("repete os exemplos da task no igual e no gradual", () => {
    expect(calculatePlan("EQUAL", GOAL)).toEqual(EXAMPLES.EQUAL);
    expect(calculatePlan("GRADUAL", GOAL)).toEqual(EXAMPLES.GRADUAL);
  });

  it("no patamar, sobe em valores redondos até um valor que se repete", () => {
    expect(calculatePlan("PLATEAU", GOAL)).toEqual(
      toCentsList([240, 280, 320, 360, 410, 450, ...repeat(6, 490)]),
    );
  });

  it("sempre respeita as próprias regras", () => {
    const totals = [1, 100, 5_000, 99_999, 123_457, 500_007, 9_999_999_999];
    const months = [1, 2, 3, 4, 5, 7, 12, 13, 24, 60, 120];
    let count = 0;
    for (const total of totals) {
      for (const length of months) {
        const average = Math.ceil(total / length);
        const ceilings = [null, average, average + 1, average + 3, average * 2];
        for (const ceiling of ceilings) {
          const goal = createGoal(total, length, ceiling);
          for (const model of PIGGY_BANK_PLAN_MODELS) {
            const amounts = calculatePlan(model, goal);
            // Os dois mínimos e o teto justo são os únicos motivos para faltar.
            expect(amounts === null).toBe(
              getModelObstacle(model, goal) !== null,
            );
            if (!amounts) continue;
            expect(getPlanProblem(model, amounts, goal)).toBeNull();
            count += 1;
          }
        }
      }
    }
    expect(count).toBeGreaterThan(500);
  });

  it.each([
    [1000, 2],
    [5000, 12],
    [3600, 6],
    [20_000, 36],
  ])("R$ %d em %d meses: usa múltiplos de R$ 10", (total, months) => {
    for (const model of ["GRADUAL", "PLATEAU"] as const) {
      const amounts = calculatePlan(model, createGoal(total * 100, months));
      expect(amounts?.every((amount) => amount % 1000 === 0) ?? true).toBe(
        true,
      );
    }
  });

  /** Procura à mão, para conferir que só falta um modelo quando ele não existe. */
  const existsPlan = (model: PiggyBankPlanModel, goal: PlanGoal) => {
    const { total, months, ceiling } = goal;
    const search = (amounts: number[], rest: number): boolean => {
      if (amounts.length === months) {
        return rest === 0 && getPlanProblem(model, amounts, goal) === null;
      }
      for (let next = 1; next <= Math.min(rest, ceiling ?? rest); next += 1) {
        if (search([...amounts, next], rest - next)) return true;
      }
      return false;
    };
    return search([], total);
  };

  it.each(["GRADUAL", "PLATEAU"] as const)(
    "%s: com teto, só falta quando não há como montar",
    (model) => {
      for (const months of [4, 5]) {
        for (const ceiling of [9, 10]) {
          const largest = ceiling * months;
          for (let total = largest * 0.7; total <= largest; total += 1) {
            const goal = createGoal(Math.ceil(total), months, ceiling);
            if (calculatePlan(model, goal) === null) {
              expect([goal, existsPlan(model, goal)]).toEqual([goal, false]);
            }
          }
        }
      }
    },
  );
});

describe("getModelObstacle", () => {
  it.each<[number, (string | null)[]]>([
    [
      1,
      [null, "precisa de pelo menos 2 meses", "precisa de pelo menos 4 meses"],
    ],
    [3, [null, null, "precisa de pelo menos 4 meses"]],
    [4, [null, null, null]],
  ])("em %d meses", (months, obstacles) => {
    const goal = createGoal(100_000, months);
    expect(
      PIGGY_BANK_PLAN_MODELS.map((model) => getModelObstacle(model, goal)),
    ).toEqual(obstacles);
  });

  it("explica quando é o teto e quando é o valor", () => {
    // Guardar o teto todos os meses dá a conta exata, então só cabe o igual.
    const exact = createGoal(120_000, 12, 10_000);
    expect(getModelObstacle("EQUAL", exact)).toBeNull();
    expect(getModelObstacle("GRADUAL", exact)).toBe("não cabe no teto mensal");
    expect(getModelObstacle("PLATEAU", exact)).toBe("não cabe no teto mensal");
    expect(getModelObstacle("GRADUAL", createGoal(5, 12))).toMatch(/baixo/);
  });

  it("sabe quando o teto não alcança o valor", () => {
    expect(isCeilingTooLow(createGoal(120_000, 12, 9_999))).toBe(true);
    expect(isCeilingTooLow(createGoal(120_000, 12, 10_000))).toBe(false);
    expect(isCeilingTooLow(createGoal(120_000, 12))).toBe(false);
  });
});

describe("prazo do plano", () => {
  it("conta o mês de início e o da data máxima", () => {
    expect(countMonths("2026-12", "2026-12")).toBe(1);
    expect(countMonths("2026-12", "2027-11")).toBe(12);
    expect(countMonths("2027-01", "2026-12")).toBe(0);
  });

  it("em meses, termina no último dia do último mês", () => {
    expect(getPlanEndDate("2026-12", 1)).toBe("2026-12-31");
    expect(getPlanEndDate("2026-12", 3)).toBe("2027-02-28");
    expect(getPlanEndDate("2027-03", 12)).toBe("2028-02-29");
  });

  it("começa no mês atual ou no próximo", () => {
    expect(getPlanStartMonths(new Date("2026-12-31T12:00:00Z"))).toEqual([
      "2026-12",
      "2027-01",
    ]);
    const [current, next] = getPlanStartMonths();
    const isValid = (startMonth: string, endDate: string) =>
      piggyBankPlanFormSchema.safeParse({
        startMonth,
        endDate,
        monthlyCeiling: null,
      }).success;
    expect(isValid(current, getPlanEndDate(current, 1))).toBe(true);
    expect(isValid(next, getPlanEndDate(next, 120))).toBe(true);
    expect(isValid(next, getPlanEndDate(next, 121))).toBe(false);
    expect(isValid(next, getPlanEndDate(current, 1))).toBe(false);
    expect(isValid("2020-01", getPlanEndDate(next, 1))).toBe(false);
    expect(isValid(current, "2020-01-31")).toBe(false);
  });
});
