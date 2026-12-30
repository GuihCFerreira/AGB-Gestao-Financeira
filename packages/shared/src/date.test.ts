import { describe, expect, it } from "vitest";
import {
  formatDate,
  getCurrentMonth,
  getMonthDateRange,
  monthSchema,
} from "./date";

describe("getMonthDateRange", () => {
  it("usa a virada do mês no fuso de São Paulo", () => {
    const range = getMonthDateRange("02", new Date("2026-06-15T12:00:00Z"));
    expect(range.gte.toISOString()).toBe("2026-02-01T03:00:00.000Z");
    expect(range.lt.toISOString()).toBe("2026-03-01T03:00:00.000Z");
  });

  it("vira o ano em dezembro", () => {
    const range = getMonthDateRange("12", new Date("2026-06-15T12:00:00Z"));
    expect(range.gte.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(range.lt.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });

  it("continua no ano anterior enquanto não vira em São Paulo", () => {
    const range = getMonthDateRange("12", new Date("2027-01-01T01:00:00Z"));
    expect(range.gte.toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
});

it("getCurrentMonth considera o fuso de São Paulo", () => {
  expect(getCurrentMonth(new Date("2026-02-01T01:00:00Z"))).toBe("01");
  expect(getCurrentMonth(new Date("2026-02-01T03:00:00Z"))).toBe("02");
});

it("formatDate considera o fuso de São Paulo", () => {
  expect(formatDate("2026-02-01T01:00:00Z")).toBe("31/01/2026");
});

it.each(["00", "13", "1", "", "ab"])("monthSchema rejeita %j", (month) => {
  expect(monthSchema.safeParse(month).success).toBe(false);
});
