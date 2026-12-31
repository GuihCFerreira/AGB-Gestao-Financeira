import { describe, expect, it } from "vitest";
import { sumMoney } from "./money";
import {
  confirmPlanMonthSchema,
  getPlanProgress,
  type PiggyBankPlanEntry,
  simulateConfirmation,
} from "./piggy-bank-progress";

const PLATEAU = [250, 250, 350, 350, 400, 400, 500, 500, 500, 500, 500, 500];
const START = "2027-01";

let id = 0;
const confirm = (
  month: number,
  amount: number,
  distributes = false,
): PiggyBankPlanEntry => ({
  id: (id += 1),
  month: `2027-${String(month).padStart(2, "0")}`,
  amount,
  distributes,
});
const extra = (amount: number): PiggyBankPlanEntry => ({
  id: (id += 1),
  month: null,
  amount,
  distributes: false,
});
const createPlan = (
  entries: PiggyBankPlanEntry[],
  { amounts = PLATEAU, previousChange = 0 } = {},
) => ({ startMonth: START, amounts, tracking: { entries, previousChange } });
const getProgress = (...args: Parameters<typeof createPlan>) =>
  getPlanProgress(createPlan(...args));
const getPlanned = (progress: ReturnType<typeof getPlanProgress>) =>
  progress.months.map(({ planned }) => planned);

/** guardado + meses pendentes + valor em aberto − extras disponíveis = meta */
const expectBalance = (...args: Parameters<typeof createPlan>) => {
  const { tracking, amounts } = createPlan(...args);
  const { months, openAmount, extras, missing } = getProgress(...args);
  const saved = sumMoney([
    tracking.previousChange,
    ...tracking.entries.map(({ amount }) => amount),
  ]);
  const goal = sumMoney(amounts);
  expect(missing).toBe(Math.max(0, sumMoney([goal, -saved])));
  expect(openAmount * extras.available).toBe(0);
  expect(sumMoney([extras.used, extras.available])).toBe(extras.total);
  const pending = months.filter(({ status }) => status === "PENDING");
  if (missing > 0) {
    expect(
      sumMoney([
        saved,
        ...pending.map(({ planned }) => planned),
        openAmount,
        -extras.available,
      ]),
    ).toBe(goal);
  } else {
    expect(pending).toEqual([]);
    expect(openAmount).toBe(0);
  }
};

describe("getPlanProgress", () => {
  it("começa com tudo pendente", () => {
    const progress = getProgress([]);
    expect(getPlanned(progress)).toEqual(PLATEAU);
    expect(progress).toMatchObject({
      nextMonth: { month: START, planned: 250, deposited: null },
      extras: { total: 0, used: 0, available: 0 },
      openAmount: 0,
      missing: 5000,
    });
  });

  // Os três cenários da task: meses 1 e 2 com R$ 250 e o mês 3 com R$ 260.
  it.each([
    [0, 0, 90, [360, 410, 410, ...Array(6).fill(510)], 0],
    [50, 50, 40, [354.44, 404.44, 404.44, ...Array(5).fill(504.44), 504.48], 0],
    [100, 90, 0, PLATEAU.slice(3), 10],
  ])(
    "com R$ %d de extras, usa %d e distribui %d",
    (extras, used, shortage, planned, available) => {
      const entries = [
        confirm(1, 250),
        confirm(2, 250),
        ...(extras > 0 ? [extra(extras)] : []),
      ];
      expect(simulateConfirmation(createPlan(entries), 260)).toMatchObject({
        shortage,
        usedExtras: used,
        canDistribute: true,
      });
      const args = [[...entries, confirm(3, 260, true)]] as const;
      const progress = getProgress([...args[0]]);
      expect(getPlanned(progress).slice(3)).toEqual(planned);
      expect(progress.extras).toEqual({ total: extras, used, available });
      expect(progress.openAmount).toBe(0);
      expectBalance([...args[0]]);
    },
  );

  it("sem distribuir, a falta fica em aberto e os próximos extras a cobrem", () => {
    const entries = [confirm(1, 100)];
    expect(getProgress(entries)).toMatchObject({ openAmount: 150 });
    expect(getPlanned(getProgress(entries))).toEqual(PLATEAU);
    entries.push(extra(100));
    expect(getProgress(entries)).toMatchObject({
      openAmount: 50,
      extras: { total: 100, used: 100, available: 0 },
    });
    // O que passar do previsto em um mês também cobre.
    entries.push(confirm(2, 330));
    expect(getProgress(entries)).toMatchObject({
      openAmount: 0,
      extras: { total: 180, used: 150, available: 30 },
    });
    expectBalance(entries);
  });

  it("um mês com zero usa os extras como qualquer falta", () => {
    const progress = getProgress([extra(200), confirm(1, 0, true)]);
    expect(progress.months[0]).toMatchObject({
      deposited: 0,
      status: "CONFIRMED",
    });
    expect(progress.extras.available).toBe(0);
    expect(sumMoney(getPlanned(progress).slice(1))).toBe(4800);
  });

  it("no último mês, a falta fica em aberto mesmo pedindo para distribuir", () => {
    const options = { amounts: [100, 100] };
    const entries = [confirm(1, 100)];
    expect(
      simulateConfirmation(createPlan(entries, options), 40),
    ).toMatchObject({ shortage: 60, canDistribute: false });
    entries.push(confirm(2, 40, true));
    expect(getProgress(entries, options)).toMatchObject({
      openAmount: 60,
      missing: 60,
      nextMonth: null,
    });
    expectBalance(entries, options);
  });

  it("dispensa os meses que sobram quando a meta é alcançada antes", () => {
    const entries = [confirm(1, 250), extra(4750)];
    const progress = getProgress(entries);
    expect(progress).toMatchObject({ missing: 0, nextMonth: null });
    expect(progress.months.map(({ status }) => status)).toEqual([
      "CONFIRMED",
      ...Array(11).fill("DISMISSED"),
    ]);
    // Excluir o extra traz os meses de volta.
    expect(getProgress(entries.slice(0, 1)).nextMonth?.month).toBe("2027-02");
  });

  it("excluir o depósito de um mês o deixa pendente, e ele é o próximo", () => {
    const entries = [confirm(1, 250), confirm(2, 100, true), confirm(3, 400)];
    const withoutSecond = [entries[0]!, entries[2]!];
    const progress = getProgress(withoutSecond);
    expect(progress.nextMonth).toMatchObject({
      month: "2027-02",
      planned: 250,
    });
    expect(progress.extras.total).toBe(50);
    expectBalance(withoutSecond);
  });

  it("editar um depósito refaz a distribuição com a mesma escolha", () => {
    const getSecond = (first: PiggyBankPlanEntry) =>
      getProgress([first]).months[1]?.planned;
    expect(getSecond(confirm(1, 140, true))).toBe(260);
    expect(getSecond(confirm(1, 30, true))).toBe(270);
    // Confirmado sem falta, nunca houve escolha: fica em aberto.
    expect(getProgress([confirm(1, 30)])).toMatchObject({ openAmount: 220 });
  });

  it("conta as mudanças nos depósitos de antes do plano", () => {
    expect(getProgress([], { previousChange: -300 })).toMatchObject({
      openAmount: 300,
      missing: 5300,
    });
    expect(getProgress([], { previousChange: 300 })).toMatchObject({
      extras: { total: 300, used: 0, available: 300 },
      missing: 4700,
    });
    expectBalance([extra(100)], { previousChange: -300 });
  });

  it("fecha a conta em qualquer sequência, com edições e exclusões", () => {
    let seed = 7;
    const random = (max: number) => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed % max;
    };
    for (let round = 0; round < 300; round += 1) {
      const options = {
        amounts: Array.from(
          { length: 1 + random(14) },
          () => (1 + random(90_000)) / 100,
        ),
        previousChange: random(3) === 0 ? (random(40_000) - 20_000) / 100 : 0,
      };
      const entries: PiggyBankPlanEntry[] = [];
      for (let step = 0; step < 25; step += 1) {
        const { nextMonth } = getProgress(entries, options);
        const action = random(6);
        const position = random(entries.length || 1);
        if (action === 0) entries.push(extra((1 + random(30_000)) / 100));
        else if (action === 1) entries.splice(position, 1);
        else if (action === 2 && entries[position]) {
          entries[position] = {
            ...entries[position],
            amount: (1 + random(80_000)) / 100,
          };
        } else if (nextMonth) {
          entries.push({
            ...extra((random(3) * random(60_000)) / 100),
            month: nextMonth.month,
            distributes: random(2) === 0,
          });
        }
        expectBalance(entries, options);
      }
    }
  });
});

describe("simulateConfirmation", () => {
  it("não vê falta quando o valor alcança o previsto", () => {
    for (const amount of [250, 600]) {
      expect(simulateConfirmation(createPlan([]), amount)).toMatchObject({
        shortage: 0,
        usedExtras: 0,
      });
    }
  });

  it("não conta um valor que já estava em aberto", () => {
    const plan = createPlan([confirm(1, 100)]);
    expect(simulateConfirmation(plan, 200).shortage).toBe(50);
    expect(simulateConfirmation(plan, 300).shortage).toBe(0);
  });
});

it("confirma com zero, mas não com valor negativo nem data futura", () => {
  const isValid = (changes: object) =>
    confirmPlanMonthSchema.safeParse({
      month: START,
      amount: 0,
      date: "2026-12-01",
      distributes: null,
      ...changes,
    }).success;
  expect(isValid({})).toBe(true);
  expect(isValid({ amount: -1 })).toBe(false);
  expect(isValid({ amount: undefined })).toBe(false);
  expect(isValid({ date: "2099-01-01" })).toBe(false);
});
