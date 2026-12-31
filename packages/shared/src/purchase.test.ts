import { expect, it } from "vitest";
import { toCents } from "./money";
import { getInstallmentAmounts, purchaseFormSchema } from "./purchase";

it.each([
  [100, 3, [33.34, 33.33, 33.33]],
  [100, 1, [100]],
  [0.05, 3, [0.03, 0.01, 0.01]],
  [1000, 4, [250, 250, 250, 250]],
])("divide o total de %d em %dx", (amount, installments, expected) => {
  expect(
    getInstallmentAmounts({ amount, amountType: "TOTAL", installments }),
  ).toEqual(expected);
});

it("a soma das parcelas sempre bate com o total", () => {
  for (const total of [0.99, 19.9, 1234.56, 99_999_999.99]) {
    for (let installments = 1; installments <= 48; installments++) {
      const cents = getInstallmentAmounts({
        amount: total,
        amountType: "TOTAL",
        installments,
      }).reduce((sum, amount) => sum + toCents(amount), 0);
      expect(cents).toBe(toCents(total));
    }
  }
});

it("repete o valor informado por parcela", () => {
  expect(
    getInstallmentAmounts({
      amount: 33.33,
      amountType: "INSTALLMENT",
      installments: 3,
    }),
  ).toEqual([33.33, 33.33, 33.33]);
});

const purchase = {
  name: "TV",
  amount: 100,
  categoryId: "cm0000000000000000000000",
  creditCardId: "cm0000000000000000000000",
  date: "2026-12-10",
  installments: 3,
  amountType: "TOTAL",
};

it("aceita uma compra válida", () => {
  expect(purchaseFormSchema.safeParse(purchase).success).toBe(true);
});

it.each([
  { installments: 0 },
  { installments: 1.5 },
  { installments: 121 },
  { amount: 0.02 },
  { date: "10/12/2026" },
  { creditCardId: "" },
])("rejeita %j", (overrides) => {
  expect(
    purchaseFormSchema.safeParse({ ...purchase, ...overrides }).success,
  ).toBe(false);
});
