import type { Category, Transaction } from "@agb-finance/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  asUser,
  createTestApp,
  db,
  getCategoryId,
  resetDatabase,
} from "./helpers";

const app = createTestApp();
const request = (
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  payload?: object,
  userId = "user_alice",
) => app.inject({ method, url, payload, headers: asUser(userId) });

const getCategories = async (userId?: string) =>
  (await request("GET", "/categories", undefined, userId)).json<Category[]>();
const getNames = async (userId?: string) =>
  (await getCategories(userId)).map(({ name }) => name);
const createCategory = async (name: string) =>
  (await request("POST", "/categories", { name })).json<{ id: string }>().id;
const createTransaction = (overrides: object = {}) =>
  request("POST", "/transactions", {
    name: "Ração",
    amount: 80,
    type: "EXPENSE",
    categoryId: getCategoryId("FOOD"),
    paymentMethod: "PIX",
    date: new Date().toISOString(),
    isSettled: true,
    ...overrides,
  });
const subscription = {
  name: "Plano pet",
  amount: 50,
  day: 10,
  chargeToCreditCard: false,
  creditCardId: null,
  endDate: null,
};

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("categorias iniciais", () => {
  it("são criadas uma vez só, mesmo com acessos simultâneos", async () => {
    await Promise.all(Array.from({ length: 5 }, () => getNames("user_new")));
    expect(await getNames("user_new")).toEqual([
      "Alimentação",
      "Cofrinho",
      "Educação",
      "Entretenimento",
      "Moradia",
      "Outros",
      "Reembolso",
      "Salário",
      "Saúde",
      "Transporte",
      "Utilidades",
    ]);
  });

  it("não voltam depois de excluídas", async () => {
    const id = getCategoryId("HEALTH");
    expect((await request("DELETE", `/categories/${id}`)).statusCode).toBe(204);
    expect(await getNames()).not.toContain("Saúde");
  });
});

describe("cadastro e edição", () => {
  it("a nova categoria pode ser usada, e o novo nome vale para tudo", async () => {
    const id = await createCategory("  Pets ");
    expect((await createTransaction({ categoryId: id })).statusCode).toBe(201);
    const getCategoryName = async () =>
      (await request("GET", "/transactions")).json<Transaction[]>()[0]
        ?.categoryName;
    expect(await getCategoryName()).toBe("Pets");
    const response = await request("PUT", `/categories/${id}`, {
      name: "Bichos",
    });
    expect(response.statusCode).toBe(204);
    expect(await getCategoryName()).toBe("Bichos");
  });

  it("não aceita nome repetido, mas deixa mudar as maiúsculas", async () => {
    const repeated = await request("POST", "/categories", { name: "saúde" });
    expect(repeated.statusCode).toBe(409);
    const rename = (name: string) =>
      request("PUT", `/categories/${getCategoryId("HEALTH")}`, { name });
    expect((await rename("MORADIA")).statusCode).toBe(409);
    expect((await rename("SAÚDE")).statusCode).toBe(204);
  });

  it.each(["", "   ", "x".repeat(41)])("rejeita o nome %j", async (name) => {
    const response = await request("POST", "/categories", { name });
    expect(response.statusCode).toBe(400);
  });
});

describe("exclusão", () => {
  const remove = (id: string) => request("DELETE", `/categories/${id}`);

  it("só sem lançamentos", async () => {
    const id = await createCategory("Pets");
    await createTransaction({ categoryId: id });
    const category = (await getCategories()).find((item) => item.id === id);
    expect(category).toMatchObject({
      transactionsCount: 1,
      subscriptionsCount: 0,
    });
    expect((await remove(id)).statusCode).toBe(409);
    await db.transaction.deleteMany();
    expect((await remove(id)).statusCode).toBe(204);
  });

  it("também não com uma assinatura", async () => {
    const id = await createCategory("Pets");
    await request("POST", "/subscriptions", {
      ...subscription,
      categoryId: id,
    });
    await db.transaction.deleteMany();
    expect((await remove(id)).statusCode).toBe(409);
  });

  it.each(["REIMBURSEMENT", "PIGGY_BANK"] as const)(
    "nunca a %s, que o sistema usa",
    async (key) => {
      const id = getCategoryId(key);
      expect((await remove(id)).statusCode).toBe(409);
      const rename = await request("PUT", `/categories/${id}`, {
        name: "Devoluções",
      });
      expect(rename.statusCode).toBe(204);
    },
  );
});

it("não mostra, altera nem usa categorias de outra pessoa", async () => {
  const id = await createCategory("Pets");
  expect(await getNames("user_bob")).not.toContain("Pets");
  const url = `/categories/${id}`;
  const responses = await Promise.all([
    request("PUT", url, { name: "X" }, "user_bob"),
    request("DELETE", url, undefined, "user_bob"),
  ]);
  expect(responses.map(({ statusCode }) => statusCode)).toEqual([404, 404]);

  const categoryId = getCategoryId("FOOD", "user_bob");
  expect((await createTransaction({ categoryId })).statusCode).toBe(409);
  const response = await request("POST", "/subscriptions", {
    ...subscription,
    categoryId,
  });
  expect(response.statusCode).toBe(409);
});
