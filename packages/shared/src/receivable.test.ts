import { describe, expect, it } from "vitest";
import { distributeAmount, sumMoney } from "./money";
import {
  getEqualShare,
  isRoundingLeftover,
  ReceivableSplit,
  ReceivableStatus,
  splitReceivable,
  summarizeReceivable,
} from "./receivable";

const { EQUAL, MANUAL } = ReceivableSplit;

describe("getEqualShare", () => {
  it.each([
    [10.67, 1, 10.7],
    [10.43, 1, 10.45],
    [10.45, 1, 10.45],
    [100, 3, 33.35],
    [0.3, 2, 0.15],
    // Em ponto flutuante, 4,35 * 100 dá 434,99.
    [4.35, 1, 4.35],
    [8.7, 2, 4.35],
    [99_999_999.99, 1, 100_000_000],
  ])("R$ %d entre %d dá %d", (total, count, expected) => {
    expect(getEqualShare(total, count)).toBe(expected);
  });

  it("é sempre múltiplo de 5 centavos e cobre o total com a menor sobra", () => {
    for (let cents = 1; cents <= 3000; cents++) {
      for (const count of [2, 3, 7]) {
        const share = Math.round(getEqualShare(cents / 100, count) * 100);
        expect(share % 5).toBe(0);
        expect(share * count).toBeGreaterThanOrEqual(cents);
        expect((share - 5) * count).toBeLessThan(cents);
      }
    }
  });
});

describe("splitReceivable", () => {
  it("igual: a minha parte absorve o arredondamento", () => {
    expect(
      splitReceivable({ total: 100, split: EQUAL, amounts: [0, 0] }),
    ).toEqual({ amounts: [33.35, 33.35], myShare: 33.3, error: null });
  });

  it("igual: aceita até R$ 0,25 de excesso", () => {
    // 6 x 16,70 = 100,20 e 8 x 12,55 = 100,40.
    const getError = (total: number, others: number) =>
      splitReceivable({ total, split: EQUAL, amounts: Array(others).fill(0) })
        .error;
    expect(getError(100, 5)).toBeNull();
    expect(getError(100.15, 7)).toBeNull(); // 100,40: exatamente 0,25
    expect(getError(100.14, 7)).toMatch(/modo manual/);
  });

  it("igual: não deixa a minha parte negativa", () => {
    const { error } = splitReceivable({
      total: 0.01,
      split: EQUAL,
      amounts: [0, 0],
    });
    expect(error).toMatch(/passa do total/);
  });

  describe("sem a minha parte", () => {
    const split = (options: Partial<Parameters<typeof splitReceivable>[0]>) =>
      splitReceivable({
        total: 100,
        split: EQUAL,
        includesMe: false,
        amounts: [0, 0, 0],
        ...options,
      });

    it("igual: todos pagam o mesmo, mesmo passando um pouco do total", () => {
      expect(split({})).toEqual({
        amounts: [33.35, 33.35, 33.35],
        myShare: 0,
        error: null,
      });
      expect(split({ amounts: [0] }).amounts).toEqual([100]);
      expect(split({ total: 10.43, amounts: [0] }).amounts).toEqual([10.45]);
      // O limite de R$ 0,25 continua valendo.
      const many = split({ total: 100.14, amounts: Array(8).fill(0) });
      expect(many.error).toMatch(/modo manual/);
    });

    it("igual: quem falta pagar divide o que resta", () => {
      const options = { total: 120, amounts: [0, 0], paidAmounts: [33.35] };
      expect(split(options).amounts).toEqual([43.35, 43.35]);
      expect(split({ ...options, total: 30 }).error).toMatch(/passa do total/);
    });

    it("manual: aceita a mesma folga, para mais ou para menos", () => {
      const manual = (amount: number) =>
        split({ split: MANUAL, amounts: [amount, amount, amount] });
      expect(manual(33.35)).toMatchObject({ myShare: 0, error: null });
      expect(manual(33.38)).toMatchObject({ myShare: 0, error: null });
      expect(manual(33.39).error).toMatch(/passa do total/);
      // Os 12,55 que a igual recusa para 8 pessoas valem na manual.
      const amounts = Array(8).fill(12.55);
      expect(split({ total: 100.01, split: MANUAL, amounts }).error).toBeNull();

      expect(isRoundingLeftover(manual(33.33).myShare, 3)).toBe(true);
      expect(isRoundingLeftover(manual(33.2).myShare, 3)).toBe(false);
    });
  });

  it("manual: a minha parte é o que sobra, contando quem já pagou", () => {
    expect(
      splitReceivable({
        total: 150,
        split: MANUAL,
        amounts: [40.1],
        paidAmounts: [30.2],
      }),
    ).toEqual({ amounts: [40.1], myShare: 79.7, error: null });
    const split = (amount: number) =>
      splitReceivable({ total: 50, split: MANUAL, amounts: [amount] });
    expect(split(50)).toMatchObject({ myShare: 0, error: null });
    expect(split(50.01).error).toMatch(/passa do total/);
  });
});

describe("summarizeReceivable", () => {
  const pending = { amount: 10.1, paidOn: null, depositId: null };
  const paid = { amount: 20.2, paidOn: "2026-06-01", depositId: null };
  const deposited = { amount: 30.3, paidOn: "2026-06-01", depositId: "x" };

  it("calcula os totais", () => {
    expect(summarizeReceivable(100, [pending, paid, deposited])).toEqual({
      status: ReceivableStatus.PARTIAL,
      total: 100,
      myShare: 39.4,
      othersTotal: 60.6,
      receivedTotal: 50.5,
      pendingTotal: 10.1,
      toDepositTotal: 20.2,
    });
  });

  it.each([
    [[pending, pending], ReceivableStatus.OPEN],
    [[pending, deposited], ReceivableStatus.PARTIAL],
    [[paid, deposited], ReceivableStatus.RECEIVED],
    [[paid, paid], ReceivableStatus.RECEIVED],
    [[deposited, deposited], ReceivableStatus.SETTLED],
  ])("situação %#", (people, status) => {
    expect(summarizeReceivable(100, people).status).toBe(status);
  });
});

describe("distributeAmount", () => {
  it("é proporcional e fecha o total exato", () => {
    expect(distributeAmount(33.3, [33.34, 33.33, 33.33])).toEqual([
      11.1, 11.1, 11.1,
    ]);
    expect(distributeAmount(10, [0, 30, 10])).toEqual([0, 7.5, 2.5]);
    expect(distributeAmount(0, [10, 10])).toEqual([0, 0]);
    for (let cents = 0; cents <= 500; cents++) {
      const parts = distributeAmount(cents / 100, [1.67, 1.67, 1.66]);
      expect(sumMoney(parts)).toBe(cents / 100);
      expect(Math.min(...parts)).toBeGreaterThanOrEqual(0);
    }
  });
});
