import { expect, it } from "vitest";
import { createTestApp, createToken } from "./helpers";

const app = createTestApp();
const getTransactions = (headers: Record<string, string> = {}) =>
  app.inject({ url: "/transactions", headers });

it("deixa /health público", async () => {
  expect((await app.inject("/health")).statusCode).toBe(200);
});

it.each([
  ["GET", "/transactions"],
  ["POST", "/transactions"],
  ["PUT", "/transactions/cm0000000000000000000000"],
  ["DELETE", "/transactions/cm0000000000000000000000"],
  ["GET", "/dashboard?year=2026&month=01"],
  ["POST", "/ai-reports"],
  ["GET", "/ai-reports/quota"],
  ["GET", "/categories"],
  ["POST", "/categories"],
  ["PUT", "/categories/cm0000000000000000000000"],
  ["DELETE", "/categories/cm0000000000000000000000"],
  ["GET", "/piggy-banks"],
  ["GET", "/piggy-banks/summary"],
  ["GET", "/piggy-banks/cm0000000000000000000000"],
  ["POST", "/piggy-banks"],
  ["PUT", "/piggy-banks/cm0000000000000000000000"],
  ["DELETE", "/piggy-banks/cm0000000000000000000000"],
  ["POST", "/piggy-banks/cm0000000000000000000000/archive"],
  ["POST", "/piggy-banks/cm0000000000000000000000/unarchive"],
  ["POST", "/piggy-banks/cm0000000000000000000000/deposits"],
  ["POST", "/piggy-banks/cm0000000000000000000000/withdrawals"],
  ["PUT", "/transactions/cm0000000000000000000000/piggy-bank"],
  ["POST", "/piggy-banks/cm0000000000000000000000/plans"],
  [
    "POST",
    "/piggy-banks/cm0000000000000000000000/plans/cm0000000000000000000000/choice",
  ],
  ["DELETE", "/piggy-banks/cm0000000000000000000000/plan"],
  ["POST", "/piggy-banks/cm0000000000000000000000/plan/months"],
  ["DELETE", "/piggy-banks/cm0000000000000000000000/plan/months/1"],
  ["GET", "/credit-cards"],
  ["POST", "/credit-cards"],
  ["PUT", "/credit-cards/cm0000000000000000000000"],
  ["GET", "/credit-cards/cm0000000000000000000000/invoices/2026-01"],
  ["POST", "/purchases"],
  ["PUT", "/purchases/cm0000000000000000000000"],
  ["DELETE", "/purchases/cm0000000000000000000000?scope=ALL"],
  ["GET", "/subscriptions"],
  ["POST", "/subscriptions"],
  ["PUT", "/subscriptions/cm0000000000000000000000"],
  ["POST", "/subscriptions/cm0000000000000000000000/cancel"],
] as const)("exige login em %s %s", async (method, url) => {
  expect((await app.inject({ method, url })).statusCode).toBe(401);
});

it("aceita um token válido", async () => {
  const response = await getTransactions({
    authorization: `Bearer ${createToken("user_a")}`,
  });
  expect(response.statusCode).toBe(200);
});

it("ignora o token enviado por cookie", async () => {
  const response = await getTransactions({
    cookie: `__session=${createToken("user_a")}`,
  });
  expect(response.statusCode).toBe(401);
});

const now = Math.floor(Date.now() / 1000);
it.each([
  ["malformado", "abc"],
  ["expirado", createToken("user_a", { claims: { exp: now - 60 } })],
  [
    "de outra origem",
    createToken("user_a", { claims: { azp: "https://x.com" } }),
  ],
  ["de sessão pendente", createToken("user_a", { claims: { sts: "pending" } })],
  [
    "assinado por outra chave",
    createToken("user_a", { signedByUnknownKey: true }),
  ],
])("rejeita token %s", async (_name, token) => {
  const response = await getTransactions({ authorization: `Bearer ${token}` });
  expect(response.statusCode).toBe(401);
});
