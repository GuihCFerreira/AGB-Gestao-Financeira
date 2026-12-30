import { expect, it } from "vitest";
import { getSettledOn } from "./transaction";

const now = new Date("2026-06-15T12:00:00Z");

it.each([
  ["passada", "2026-06-10T12:00:00Z", null, "2026-06-10"],
  ["de hoje", "2026-06-15T12:00:00Z", null, "2026-06-15"],
  ["adiantada", "2026-07-05T12:00:00Z", null, "2026-06-15"],
  ["já marcada", "2026-07-05T12:00:00Z", "2026-06-01", "2026-06-01"],
])("transação %s entra no saldo em um dia certo", (_n, date, previous, day) => {
  expect(getSettledOn(new Date(date), previous, now)).toBe(day);
});
