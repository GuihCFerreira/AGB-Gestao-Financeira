import { createHmac } from "node:crypto";
import {
  AI_REPORT_DAILY_LIMIT,
  type Dashboard,
  getCurrentMonth,
  type Transaction,
} from "@finance-ai/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  asUser,
  createTestApp,
  db,
  resetDatabase,
  WEBHOOK_SECRET,
} from "./helpers";

const app = createTestApp();
const alice = asUser("user_alice");
const bob = asUser("user_bob");
const month = getCurrentMonth();

const body = {
  name: "Mercado",
  amount: 123.45,
  type: "EXPENSE",
  category: "FOOD",
  paymentMethod: "PIX",
  date: new Date().toISOString(),
};

const create = async (overrides: object = {}, headers = alice) => {
  const response = await app.inject({
    method: "POST",
    url: "/transactions",
    headers,
    payload: { ...body, ...overrides },
  });
  expect(response.statusCode).toBe(201);
  return response.json<Transaction>();
};
const list = async (headers = alice) =>
  (await app.inject({ url: "/transactions", headers })).json<Transaction[]>();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("transações", () => {
  it("cria, lista, atualiza e exclui", async () => {
    const { id } = await create();
    expect(await list()).toMatchObject([{ ...body, id }]);

    const update = await app.inject({
      method: "PUT",
      url: `/transactions/${id}`,
      headers: alice,
      payload: { ...body, name: "Feira", amount: 10 },
    });
    expect(update.statusCode).toBe(204);
    expect(await list()).toMatchObject([{ id, name: "Feira", amount: 10 }]);

    const remove = await app.inject({
      method: "DELETE",
      url: `/transactions/${id}`,
      headers: alice,
    });
    expect(remove.statusCode).toBe(204);
    expect(await list()).toEqual([]);
  });

  it("não expõe nem altera transações de outra pessoa", async () => {
    const { id } = await create();
    const url = `/transactions/${id}`;
    expect(await list(bob)).toEqual([]);

    const responses = await Promise.all([
      app.inject({ method: "PUT", url, headers: bob, payload: body }),
      app.inject({ method: "DELETE", url, headers: bob }),
    ]);
    expect(responses.map(({ statusCode }) => statusCode)).toEqual([404, 404]);
    expect(await list()).toHaveLength(1);
  });

  it("não aceita userId no corpo", async () => {
    await create({ userId: "user_bob" });
    expect(await list(bob)).toEqual([]);
  });

  it("não tem limite mensal", async () => {
    // O plano gratuito do projeto original parava em 10.
    for (let index = 0; index < 11; index++) await create();
    expect(await list()).toHaveLength(11);
  });

  it.each([
    { name: " " },
    { amount: 0 },
    { amount: 100_000_000 },
    { type: "X" },
    { date: "ontem" },
    { date: null },
  ])("rejeita %j", async (overrides) => {
    const response = await app.inject({
      method: "POST",
      url: "/transactions",
      headers: alice,
      payload: { ...body, ...overrides },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe("dashboard", () => {
  it("soma só o mês e o usuário pedidos", async () => {
    await create({ type: "DEPOSIT", category: "SALARY", amount: 1000 });
    await create({ amount: 150 });
    await create({ amount: 50, category: "HEALTH" });
    await create({ type: "INVESTMENT", category: "OTHER", amount: 300 });
    await create({ amount: 999, date: "2020-01-15T12:00:00.000Z" });
    await create({ amount: 999 }, bob);

    const response = await app.inject({
      url: `/dashboard?month=${month}`,
      headers: alice,
    });
    const dashboard = response.json<Dashboard>();
    expect(dashboard).toMatchObject({
      balance: 500,
      depositsTotal: 1000,
      expensesTotal: 200,
      investmentsTotal: 300,
      typesPercentage: { DEPOSIT: 67, EXPENSE: 13, INVESTMENT: 20 },
      totalExpensePerCategory: [
        { category: "FOOD", totalAmount: 150, percentageOfTotal: 75 },
        { category: "HEALTH", totalAmount: 50, percentageOfTotal: 25 },
      ],
    });
    expect(dashboard.lastTransactions).toHaveLength(4);
  });

  it("rejeita mês inválido", async () => {
    const response = await app.inject({
      url: "/dashboard?month=13",
      headers: alice,
    });
    expect(response.statusCode).toBe(400);
  });
});

describe("relatório de IA", () => {
  const createReport = (headers = alice) =>
    app.inject({
      method: "POST",
      url: "/ai-reports",
      headers,
      payload: { month },
    });

  it("libera para qualquer usuário até o limite diário", async () => {
    for (let index = 0; index < AI_REPORT_DAILY_LIMIT; index++) {
      const response = await createReport();
      expect(response.statusCode).toBe(200);
      expect(response.json().report).toContain("Relatório de exemplo");
    }
    expect((await createReport()).statusCode).toBe(429);
    expect((await createReport(bob)).statusCode).toBe(200);
  });
});

describe("webhook do Clerk", () => {
  const sendUserDeleted = (secret: string) => {
    // Espaços extras garantem que a assinatura usa o corpo original.
    const payload = `{ "type": "user.deleted",  "object": "event", "data": { "id": "user_alice", "deleted": true, "object": "user" } }`;
    const id = "msg_test";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac(
      "sha256",
      Buffer.from(secret.replace("whsec_", ""), "base64"),
    )
      .update(`${id}.${timestamp}.${payload}`)
      .digest("base64");
    return app.inject({
      method: "POST",
      url: "/webhooks/clerk",
      headers: {
        "content-type": "application/json",
        "svix-id": id,
        "svix-timestamp": timestamp,
        "svix-signature": `v1,${signature}`,
      },
      payload,
    });
  };

  it("apaga só os dados de quem excluiu a conta", async () => {
    await create();
    await create({}, bob);
    expect((await sendUserDeleted(WEBHOOK_SECRET)).statusCode).toBe(200);
    expect(await list()).toEqual([]);
    expect(await list(bob)).toHaveLength(1);
  });

  it("rejeita assinatura inválida", async () => {
    await create();
    const wrongSecret = `whsec_${Buffer.from("outro-segredo").toString("base64")}`;
    expect((await sendUserDeleted(wrongSecret)).statusCode).toBe(400);
    expect(await list()).toHaveLength(1);
  });
});
