import { expect, it } from "vitest";
import { formatDate } from "./date";
import { getLastChargeDate, subscriptionFormSchema } from "./subscription";

it.each([
  [10, "2026-06-10", "10/06/2026"],
  [10, "2026-06-25", "10/06/2026"],
  [10, "2026-06-09", "10/05/2026"],
  [10, "2027-01-05", "10/12/2026"],
  [31, "2026-02-28", "28/02/2026"],
])("no dia %i com fim em %s, a última é %s", (day, endDate, expected) => {
  expect(formatDate(getLastChargeDate({ day, endDate })!)).toBe(expected);
});

it("não há última cobrança sem data final", () => {
  expect(getLastChargeDate({ day: 10, endDate: null })).toBeNull();
});

it.each(["", "10/06/2026", "2026-02-30", "0002-06-10"])(
  "rejeita a data final %j",
  (endDate) => {
    const { endDate: schema } = subscriptionFormSchema.shape;
    expect(schema.safeParse(endDate).success).toBe(false);
  },
);
