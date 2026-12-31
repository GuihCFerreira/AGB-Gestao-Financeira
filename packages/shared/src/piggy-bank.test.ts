import { describe, expect, it } from "vitest";
import {
  getPiggyBankProgress,
  getTimeLeft,
  type PiggyBank,
  type PiggyBankSort,
  sortPiggyBanks,
} from "./piggy-bank";
import { transactionFormSchema } from "./transaction";

describe("getPiggyBankProgress", () => {
  it.each([
    [1000, 0, { percentage: 0, missing: 1000, isCompleted: false }],
    [1000, 250, { percentage: 25, missing: 750, isCompleted: false }],
    [1000, 999.99, { percentage: 99, missing: 0.01, isCompleted: false }],
    [1000, 1000, { percentage: 100, missing: 0, isCompleted: true }],
    [1000, 1250, { percentage: 125, missing: 0, isCompleted: true }],
    // Em ponto flutuante, 0,58 * 100 dá 57,99.
    [1, 0.58, { percentage: 58, missing: 0.42, isCompleted: false }],
  ])("meta %d com %d depositados", (targetAmount, depositedTotal, result) => {
    expect(getPiggyBankProgress({ targetAmount, depositedTotal })).toEqual(
      result,
    );
  });

  it("não existe sem um valor de meta", () => {
    expect(
      getPiggyBankProgress({ targetAmount: null, depositedTotal: 50 }),
    ).toBeNull();
  });
});

describe("sortPiggyBanks", () => {
  const create = (
    name: string,
    depositedTotal: number,
    targetAmount: number | null,
    endDate: string | null,
    withdrawnTotal = 0,
  ): PiggyBank => ({
    id: name,
    name,
    targetAmount,
    endDate,
    isArchived: false,
    hasActivePlan: false,
    depositedTotal,
    withdrawnTotal,
    available: depositedTotal - withdrawnTotal,
  });
  // Do mais novo ao mais antigo, como a API devolve.
  const piggyBanks = [
    create("viagem 10", 300, 1000, "2027-06-01"),
    create("Ágio", 900, null, null),
    create("Viagem 2", 500, 600, "2027-01-15", 450),
    create("Carro", 100, 10000, null),
  ];
  const [trip10, premium, trip2, car] = piggyBanks.map(({ id }) => id);

  it.each<
    [PiggyBankSort["id"], (string | undefined)[], (string | undefined)[]]
  >([
    ["createdAt", [car, trip2, premium, trip10], [trip10, premium, trip2, car]],
    ["name", [premium, car, trip2, trip10], [trip10, trip2, car, premium]],
    // Conta o disponível, já sem o que foi sacado.
    ["available", [trip2, car, trip10, premium], [premium, trip10, car, trip2]],
    // Sem meta ou sem data final, fica no fim nas duas direções.
    ["progress", [car, trip10, trip2, premium], [trip2, trip10, car, premium]],
    ["endDate", [trip2, trip10, premium, car], [trip10, trip2, premium, car]],
  ])("por %s", (id, ascending, descending) => {
    const getIds = (desc: boolean) =>
      sortPiggyBanks(piggyBanks, { id, desc }).map((item) => item.id);
    expect(getIds(false)).toEqual(ascending);
    expect(getIds(true)).toEqual(descending);
  });

  it("não muda a lista recebida", () => {
    const copy = [...piggyBanks];
    sortPiggyBanks(piggyBanks, { id: "name", desc: false });
    sortPiggyBanks(piggyBanks, { id: "createdAt", desc: false });
    expect(piggyBanks).toEqual(copy);
  });
});

describe("getTimeLeft", () => {
  it.each([
    ["2026-12-30", "2027-12-14", "11 meses e 14 dias"],
    ["2026-12-30", "2027-12-30", "12 meses"],
    ["2026-12-30", "2027-01-30", "1 mês"],
    ["2026-12-30", "2027-01-31", "1 mês e 1 dia"],
    ["2026-12-30", "2026-12-31", "1 dia"],
    ["2026-12-30", "2027-01-29", "30 dias"],
    // Em fevereiro não há dia 31, então vale o último.
    ["2027-01-31", "2027-02-28", "1 mês"],
    ["2027-01-31", "2027-03-01", "1 mês e 1 dia"],
    ["2028-02-29", "2029-02-28", "12 meses"],
    ["2026-12-30", "2026-12-30", "termina hoje"],
    ["2026-12-30", "2026-12-29", "prazo encerrado"],
  ])("de %s a %s: %s", (today, endDate, text) => {
    expect(getTimeLeft(endDate, new Date(`${today}T12:00:00-03:00`))).toBe(
      text,
    );
  });

  it("usa o dia no fuso do app, até o fim dele", () => {
    const lateNight = new Date("2026-12-31T02:59:00.000Z");
    expect(getTimeLeft("2026-12-31", lateNight)).toBe("1 dia");
  });
});

describe("investimentos no formulário de transação", () => {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const isValid = (overrides: object) =>
    transactionFormSchema.safeParse({
      name: "Tesouro",
      amount: 100,
      type: "INVESTMENT",
      categoryId: "cm0000000000000000000000",
      paymentMethod: "PIX",
      date: new Date(),
      isSettled: false,
      piggyBankId: null,
      ...overrides,
    }).success;

  it("não aceitam data futura, diferente dos outros tipos", () => {
    expect(isValid({})).toBe(true);
    expect(isValid({ date: tomorrow })).toBe(false);
    expect(isValid({ date: tomorrow, type: "EXPENSE" })).toBe(true);
    expect(isValid({ date: tomorrow, type: "DEPOSIT" })).toBe(true);
  });

  it("são os únicos que podem ir para um cofrinho", () => {
    const piggyBankId = "cm0000000000000000000001";
    expect(isValid({ piggyBankId })).toBe(true);
    expect(isValid({ piggyBankId, type: "EXPENSE" })).toBe(false);
    expect(isValid({ piggyBankId, type: "DEPOSIT" })).toBe(false);
  });
});
