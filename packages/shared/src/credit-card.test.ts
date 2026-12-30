import { describe, expect, it } from "vitest";
import {
  getClosingDate,
  getCurrentChargeMonth,
  getDueDate,
  getInvoiceMonth,
  getInvoiceStatus,
  getSubscriptionChargeMonth,
  getSubscriptionInvoiceMonth,
} from "./credit-card";
import { addMonths, formatDate } from "./date";

const dueNextMonth = { closingDay: 25, dueDay: 5 };
const dueSameMonth = { closingDay: 10, dueDay: 20 };
const endOfMonth = { closingDay: 31, dueDay: 8 };

it.each([
  ["antes do fechamento", "2026-12-24", dueNextMonth, "2027-01"],
  ["no dia do fechamento", "2026-12-25", dueNextMonth, "2027-02"],
  ["depois do fechamento", "2026-12-31", dueNextMonth, "2027-02"],
  ["antes, vencendo no mesmo mês", "2026-12-09", dueSameMonth, "2026-12"],
  ["no dia, vencendo no mesmo mês", "2026-12-10", dueSameMonth, "2027-01"],
  ["na véspera do fim de fevereiro", "2026-02-27", endOfMonth, "2026-03"],
  ["no último dia de fevereiro", "2026-02-28", endOfMonth, "2026-04"],
])("compra %s (%s) cai na fatura certa", (_name, date, cycle, expected) => {
  expect(getInvoiceMonth(date, cycle)).toBe(expected);
});

it("usa o último dia do mês no fechamento e no vencimento", () => {
  const cycle = { closingDay: 30, dueDay: 31 };
  expect(formatDate(getClosingDate("2026-02", cycle))).toBe("28/02/2026");
  expect(formatDate(getDueDate("2026-04", cycle))).toBe("30/04/2026");
  expect(formatDate(getClosingDate("2027-01", dueNextMonth))).toBe(
    "25/12/2026",
  );
});

it("a fatura fecha na virada do dia do fechamento em São Paulo", () => {
  const status = (now: string) =>
    getInvoiceStatus("2027-01", dueNextMonth, new Date(now));
  expect(status("2026-11-24T12:00:00Z")).toBe("FUTURE");
  expect(status("2026-12-25T02:59:59Z")).toBe("OPEN");
  expect(status("2026-12-25T03:00:00Z")).toBe("CLOSED");
});

describe("assinaturas no cartão", () => {
  it.each([dueNextMonth, dueSameMonth, endOfMonth])(
    "cada fatura recebe exatamente uma cobrança com %j",
    (cycle) => {
      for (let day = 1; day <= 31; day++) {
        for (let index = 0; index < 14; index++) {
          const invoice = addMonths("2026-01", index);
          const charge = getSubscriptionChargeMonth(invoice, day, cycle);
          expect(getSubscriptionInvoiceMonth(charge, day, cycle)).toBe(invoice);
        }
      }
    },
  );

  it("o mês atual é o da fatura aberta no cartão e o do calendário fora", () => {
    const now = new Date("2026-12-30T12:00:00Z");
    expect(getCurrentChargeMonth(10, dueNextMonth, now)).toBe("2027-01");
    expect(getCurrentChargeMonth(28, dueNextMonth, now)).toBe("2026-12");
    expect(getCurrentChargeMonth(10, null, now)).toBe("2026-12");
  });
});
