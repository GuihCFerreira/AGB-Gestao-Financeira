import { expect, it } from "vitest";
import { subscriptionFormSchema } from "./subscription";
import {
  getSettledOn,
  isCategoryAllowed,
  transactionFormSchema,
} from "./transaction";

const now = new Date("2026-06-15T12:00:00Z");

it.each([
  ["em aberto", "2026-06-10T12:00:00Z", false, null, null],
  ["passada", "2026-06-10T12:00:00Z", true, null, "2026-06-10"],
  ["de hoje", "2026-06-15T12:00:00Z", true, null, "2026-06-15"],
  ["adiantada", "2026-07-05T12:00:00Z", true, null, "2026-06-15"],
  ["já marcada", "2026-07-05T12:00:00Z", false, "2026-06-01", "2026-06-01"],
])(
  "despesa %s entra no saldo no dia certo",
  (_name, date, isSettled, previous, day) => {
    const expense = {
      type: "EXPENSE",
      date: new Date(date),
      isSettled,
    } as const;
    expect(getSettledOn(expense, previous, now)).toBe(day);
  },
);

it.each([
  ["DEPOSIT", "2026-06-10"],
  ["DEPOSIT", "2026-07-05"],
  ["INVESTMENT", "2026-06-10"],
  ["INVESTMENT", "2026-07-05"],
] as const)(
  "%s de %s entra no saldo na própria data, sem ser marcado",
  (type, day) => {
    const date = new Date(`${day}T12:00:00Z`);
    expect(getSettledOn({ type, date, isSettled: false }, null, now)).toBe(day);
  },
);

it("reembolso só vale para depósitos", () => {
  expect(isCategoryAllowed("REIMBURSEMENT", "DEPOSIT")).toBe(true);
  expect(isCategoryAllowed("REIMBURSEMENT", "EXPENSE")).toBe(false);
  expect(isCategoryAllowed("REIMBURSEMENT", "INVESTMENT")).toBe(false);
  expect(isCategoryAllowed("SALARY", "EXPENSE")).toBe(true);

  const transaction = {
    name: "Farmácia",
    amount: 50,
    category: "REIMBURSEMENT",
    paymentMethod: "PIX",
    date: now,
    isSettled: false,
  };
  const isValid = (type: string) =>
    transactionFormSchema.safeParse({ ...transaction, type }).success;
  expect(isValid("DEPOSIT")).toBe(true);
  expect(isValid("EXPENSE")).toBe(false);
  expect(
    subscriptionFormSchema.shape.category.safeParse("REIMBURSEMENT").success,
  ).toBe(false);
});
