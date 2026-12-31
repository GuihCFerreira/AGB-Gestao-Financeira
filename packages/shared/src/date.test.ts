import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  getChargeDate,
  getCurrentPeriod,
  getMonthDateRange,
  getNextReferenceMonth,
  isBetweenDays,
  monthSchema,
  yearSchema,
} from "./date";

it.each([
  ["", "", true],
  ["2026-06-10", "2026-06-10", true],
  ["2026-06-11", "", false],
  ["", "2026-06-09", false],
  ["2026-06-01", "", true],
  ["2026-06-20", "2026-06-01", false],
])("isBetweenDays de %j até %j é %s", (from, to, expected) => {
  // Ainda é dia 10 em São Paulo.
  expect(isBetweenDays("2026-06-11T02:59:00.000Z", from, to)).toBe(expected);
});

it("formatDateTime usa o fuso de São Paulo", () => {
  expect(formatDateTime("2027-01-01T02:05:00.000Z")).toBe(
    "31/12/2026 às 23:05",
  );
});

describe("getMonthDateRange", () => {
  it("usa a virada do mês no fuso de São Paulo", () => {
    const range = getMonthDateRange({ year: "2026", month: "02" });
    expect(range.gte.toISOString()).toBe("2026-02-01T03:00:00.000Z");
    expect(range.lt.toISOString()).toBe("2026-03-01T03:00:00.000Z");
  });

  it("vira o ano em dezembro", () => {
    const range = getMonthDateRange({ year: "2026", month: "12" });
    expect(range.gte.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(range.lt.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });
});

it("getCurrentPeriod considera o fuso de São Paulo", () => {
  expect(getCurrentPeriod(new Date("2027-01-01T01:00:00Z"))).toEqual({
    year: "2026",
    month: "12",
  });
  expect(getCurrentPeriod(new Date("2027-01-01T03:00:00Z"))).toEqual({
    year: "2027",
    month: "01",
  });
});

it("getNextReferenceMonth vira o ano em dezembro", () => {
  expect(getNextReferenceMonth("2026-09")).toBe("2026-10");
  expect(getNextReferenceMonth("2026-12")).toBe("2027-01");
});

it.each([
  ["2026-03", 10, "10/03/2026"],
  ["2026-04", 31, "30/04/2026"],
  ["2026-02", 29, "28/02/2026"],
  ["2028-02", 30, "29/02/2028"],
])("getChargeDate em %s no dia %i é %s", (referenceMonth, day, expected) => {
  expect(formatDate(getChargeDate(referenceMonth, day))).toBe(expected);
});

it("formatDate considera o fuso de São Paulo", () => {
  expect(formatDate("2026-02-01T01:00:00Z")).toBe("31/01/2026");
});

it.each(["00", "13", "1", "", "ab"])("monthSchema rejeita %j", (month) => {
  expect(monthSchema.safeParse(month).success).toBe(false);
});

it.each(["", "26", "0000", "20266", "abcd"])(
  "yearSchema rejeita %j",
  (year) => {
    expect(yearSchema.safeParse(year).success).toBe(false);
  },
);
