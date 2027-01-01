import {
  type Dashboard,
  getToday,
  type PiggyBank,
  type PiggyBankDetails,
  type PiggyBankSummary,
  type Transaction,
} from "@agb-finance/shared";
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
const get = async <T>(url: string) => (await request("GET", url)).json<T>();
const getStatus = async (...args: Parameters<typeof request>) =>
  (await request(...args)).statusCode;

const createId = async (url: string, payload: object) => {
  const response = await request("POST", url, payload);
  expect(response.statusCode, response.body).toBe(201);
  return response.json<{ id: string }>().id;
};
const createPiggyBank = (overrides: object = {}) =>
  createId("/piggy-banks", {
    name: "Monitor novo",
    targetAmount: 1000,
    endDate: null,
    ...overrides,
  });

const DATE = "2026-06-10";
const deposit = (id: string, amount: number, date = DATE) =>
  createId(`/piggy-banks/${id}/deposits`, { amount, date });
const withdraw = (id: string, amount: number, date = DATE) =>
  createId(`/piggy-banks/${id}/withdrawals`, { amount, date });

const getTransactionBody = (overrides: object = {}) => ({
  name: "Tesouro",
  amount: 300,
  type: "INVESTMENT",
  categoryId: getCategoryId("OTHER"),
  paymentMethod: "PIX",
  date: `${DATE}T15:00:00.000Z`,
  isSettled: false,
  piggyBankId: null,
  ...overrides,
});
const invest = (overrides: object = {}) =>
  createId("/transactions", getTransactionBody(overrides));

const getDetails = (id: string) => get<PiggyBankDetails>(`/piggy-banks/${id}`);
const getTotals = async (id: string) => {
  const { depositedTotal, withdrawnTotal, available } = await getDetails(id);
  return [depositedTotal, withdrawnTotal, available];
};
const getSummary = async () => {
  const summary = await get<PiggyBankSummary>("/piggy-banks/summary");
  return [summary.savedTotal, summary.piggyBanksTotal, summary.unassignedTotal];
};
const getDashboard = (month = "06") =>
  get<Dashboard>(`/dashboard?year=2026&month=${month}`);
const getBalance = async () => (await getDashboard()).realBalance;
const getTransactions = () => get<Transaction[]>("/transactions");

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("cadastro", () => {
  it.each([
    [{ targetAmount: null, endDate: null }],
    [{ targetAmount: 500, endDate: null }],
    [{ targetAmount: null, endDate: "2027-12-14" }],
    [{ targetAmount: 500, endDate: "2027-12-14" }],
  ])("aceita %j, e tudo pode mudar depois", async (fields) => {
    const id = await createPiggyBank(fields);
    expect(await getDetails(id)).toEqual({
      id,
      name: "Monitor novo",
      ...fields,
      isArchived: false,
      hasActivePlan: false,
      depositedTotal: 0,
      withdrawnTotal: 0,
      available: 0,
      transactions: [],
      plans: [],
      planQuota: null,
    });
    const changes = {
      name: "Viagem",
      targetAmount: 800,
      endDate: "2028-01-01",
    };
    expect(await getStatus("PUT", `/piggy-banks/${id}`, changes)).toBe(204);
    expect(await getDetails(id)).toMatchObject(changes);
  });

  it.each([
    { name: " " },
    { targetAmount: 0 },
    { targetAmount: -1 },
    { endDate: "14/12/2027" },
  ])("rejeita %j", async (fields) => {
    const body = { name: "A", targetAmount: null, endDate: null, ...fields };
    expect(await getStatus("POST", "/piggy-banks", body)).toBe(400);
  });

  it("não repete nomes", async () => {
    await createPiggyBank();
    const body = { name: "MONITOR novo", targetAmount: null, endDate: null };
    expect(await getStatus("POST", "/piggy-banks", body)).toBe(409);
  });

  it("ao mudar o nome, os lançamentos criados por ele acompanham", async () => {
    const id = await createPiggyBank();
    await deposit(id, 100);
    await withdraw(id, 40);
    await invest({ piggyBankId: id });
    await request("PUT", `/piggy-banks/${id}`, {
      name: "Viagem",
      targetAmount: null,
      endDate: null,
    });
    const names = (await getTransactions()).map(({ name }) => name).sort();
    expect(names).toEqual([
      "Depósito no cofrinho: Viagem",
      "Saque do cofrinho: Viagem",
      "Tesouro",
    ]);
  });
});

describe("depósitos", () => {
  it("são um investimento só, que conta uma vez em cada tela", async () => {
    const id = await createPiggyBank();
    const transactionId = await deposit(id, 250);

    const transactions = await getTransactions();
    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({
      id: transactionId,
      name: "Depósito no cofrinho: Monitor novo",
      type: "INVESTMENT",
      amount: 250,
      categoryId: getCategoryId("PIGGY_BANK"),
      piggyBankId: id,
    });
    const dashboard = await getDashboard();
    expect(dashboard.entries.map((entry) => entry.id)).toEqual([transactionId]);
    expect(dashboard.investmentsTotal).toBe(250);
    expect(dashboard.realBalance).toBe(-250);
    expect((await getDetails(id)).transactions).toEqual(transactions);
  });

  it("não aceitam valor zero nem data futura", async () => {
    const id = await createPiggyBank();
    for (const action of ["deposits", "withdrawals"]) {
      for (const entry of [
        { amount: 0, date: DATE },
        { amount: 10, date: "2099-01-01" },
      ]) {
        const url = `/piggy-banks/${id}/${action}`;
        expect(await getStatus("POST", url, entry)).toBe(400);
      }
    }
    expect(await deposit(id, 10, getToday())).toBeTruthy();
  });

  it("o investido do mês não soma os outros meses", async () => {
    const id = await createPiggyBank();
    await deposit(id, 100, "2026-05-31");
    await deposit(id, 200, "2026-06-01");
    expect((await getDashboard("05")).investmentsTotal).toBe(100);
    expect((await getDashboard("06")).investmentsTotal).toBe(200);
    expect(await getTotals(id)).toEqual([300, 0, 300]);
  });
});

describe("saques", () => {
  it("seguem o exemplo da meta de R$ 1.000", async () => {
    const id = await createPiggyBank();
    await deposit(id, 1000);
    expect(await getTotals(id)).toEqual([1000, 0, 1000]);
    const partial = await withdraw(id, 400);
    expect(await getTotals(id)).toEqual([1000, 400, 600]);
    await withdraw(id, 600);
    expect(await getTotals(id)).toEqual([1000, 1000, 0]);
    expect(await getBalance()).toBe(0);

    await request("DELETE", `/transactions/${partial}`);
    expect(await getTotals(id)).toEqual([1000, 600, 400]);
    expect(await getBalance()).toBe(-400);
  });

  it("criam um depósito identificado, sem reduzir o investido", async () => {
    const id = await createPiggyBank();
    await deposit(id, 1000);
    await withdraw(id, 400);
    const deposits = (await getTransactions()).filter(
      ({ type }) => type === "DEPOSIT",
    );
    expect(deposits).toHaveLength(1);
    expect(deposits[0]).toMatchObject({
      name: "Saque do cofrinho: Monitor novo",
      amount: 400,
      categoryName: "Cofrinho",
      piggyBankId: id,
    });
    expect(await getDashboard()).toMatchObject({
      investmentsTotal: 1000,
      depositsTotal: 400,
      realBalance: -600,
    });
  });

  it("não passam do disponível, nem se forem simultâneos", async () => {
    const id = await createPiggyBank();
    await deposit(id, 100);
    const url = `/piggy-banks/${id}/withdrawals`;
    const send = (amount: number) =>
      getStatus("POST", url, { amount, date: DATE });
    expect(await send(100.01)).toBe(409);
    const statuses = await Promise.all([send(60), send(60), send(60)]);
    expect(statuses.sort()).toEqual([201, 409, 409]);
    expect(await getTotals(id)).toEqual([100, 60, 40]);
  });

  it("mudam pela tela de transações, mas continuam no cofrinho", async () => {
    const id = await createPiggyBank();
    await deposit(id, 100);
    const withdrawal = await withdraw(id, 40);
    const update = (overrides: object) =>
      getStatus(
        "PUT",
        `/transactions/${withdrawal}`,
        getTransactionBody({ type: "DEPOSIT", ...overrides }),
      );
    expect(await update({ amount: 70, name: "Outro nome" })).toBe(204);
    expect(await getTotals(id)).toEqual([100, 70, 30]);
    expect(await getBalance()).toBe(-30);
    const { transactions } = await getDetails(id);
    expect(transactions.map(({ name }) => name)).toContain(
      "Saque do cofrinho: Monitor novo",
    );

    expect(await update({ amount: 100.5 })).toBe(409);
    expect(await update({ type: "INVESTMENT" })).toBe(409);
    expect(await update({ date: "2099-01-01T15:00:00.000Z" })).toBe(409);
    expect(
      await getStatus("PUT", `/transactions/${withdrawal}/piggy-bank`, {
        piggyBankId: null,
      }),
    ).toBe(409);
    expect(await getTotals(id)).toEqual([100, 70, 30]);
  });
});

describe("investimentos lançados na home", () => {
  it("aparecem no cofrinho escolhido ou em sem cofrinho", async () => {
    const id = await createPiggyBank();
    const linked = await invest({ piggyBankId: id });
    const loose = await invest({ amount: 50 });
    expect((await getDetails(id)).transactions.map((item) => item.id)).toEqual([
      linked,
    ]);
    const { unassigned } = await get<PiggyBankSummary>("/piggy-banks/summary");
    expect(unassigned.map((item) => item.id)).toEqual([loose]);
    expect(await getSummary()).toEqual([350, 300, 50]);
  });

  it("não aceitam data futura", async () => {
    const body = getTransactionBody({ date: "2099-01-01T15:00:00.000Z" });
    expect(await getStatus("POST", "/transactions", body)).toBe(400);
  });

  it("mover não altera o total guardado, o valor nem a data", async () => {
    const id = await createPiggyBank();
    const investment = await invest();
    const balance = await getBalance();
    const [before] = await getTransactions();
    const move = (piggyBankId: string | null) =>
      getStatus("PUT", `/transactions/${investment}/piggy-bank`, {
        piggyBankId,
      });
    expect(await getSummary()).toEqual([300, 0, 300]);
    expect(await move(id)).toBe(204);
    expect(await getSummary()).toEqual([300, 300, 0]);
    expect(await getBalance()).toBe(balance);
    const [after] = await getTransactions();
    expect(after).toEqual({
      ...before,
      piggyBankId: id,
      updatedAt: after!.updatedAt,
    });
    expect(await move(null)).toBe(204);
    expect(await getSummary()).toEqual([300, 0, 300]);
  });

  it("mudanças que deixariam o disponível negativo são recusadas", async () => {
    const id = await createPiggyBank();
    const other = await createPiggyBank({ name: "Viagem" });
    const investment = await invest({ piggyBankId: id });
    await withdraw(id, 200);

    const url = `/transactions/${investment}`;
    const update = (overrides: object) =>
      getStatus(
        "PUT",
        url,
        getTransactionBody({ piggyBankId: id, ...overrides }),
      );
    expect(await update({ amount: 199.99 })).toBe(409);
    expect(await update({ piggyBankId: other })).toBe(409);
    expect(await update({ type: "EXPENSE", piggyBankId: null })).toBe(409);
    expect(await getStatus("DELETE", url)).toBe(409);
    for (const piggyBankId of [null, other]) {
      const body = { piggyBankId };
      expect(await getStatus("PUT", `${url}/piggy-bank`, body)).toBe(409);
    }
    expect(await getTotals(id)).toEqual([300, 200, 100]);

    expect(await update({ amount: 200 })).toBe(204);
    expect(await getTotals(id)).toEqual([200, 200, 0]);
  });

  it("despesas e depósitos não vão para um cofrinho", async () => {
    const piggyBankId = await createPiggyBank();
    for (const type of ["EXPENSE", "DEPOSIT"]) {
      const body = getTransactionBody({ type, piggyBankId });
      expect(await getStatus("POST", "/transactions", body)).toBe(400);
      const id = await invest({ type });
      const url = `/transactions/${id}/piggy-bank`;
      expect(await getStatus("PUT", url, { piggyBankId })).toBe(409);
    }
  });
});

describe("exclusão e arquivamento", () => {
  it("sem saques, exclui e mantém os investimentos", async () => {
    const id = await createPiggyBank();
    await deposit(id, 100);
    await invest({ piggyBankId: id });
    expect(await getStatus("DELETE", `/piggy-banks/${id}`)).toBe(204);
    expect(await getSummary()).toEqual([400, 0, 400]);
    expect(await getStatus("GET", `/piggy-banks/${id}`)).toBe(404);
    expect(await getBalance()).toBe(-400);
  });

  it("com saques, só arquiva, e o total guardado não muda", async () => {
    const id = await createPiggyBank();
    const investment = await invest();
    await deposit(id, 100);
    await withdraw(id, 30);
    expect(await getStatus("DELETE", `/piggy-banks/${id}`)).toBe(409);

    const before = await getSummary();
    expect(await getStatus("POST", `/piggy-banks/${id}/archive`)).toBe(204);
    expect(await getSummary()).toEqual(before);
    const [listed] = await get<PiggyBank[]>("/piggy-banks");
    expect(listed).toMatchObject({ id, isArchived: true, available: 70 });

    const entry = { amount: 10, date: DATE };
    const attempts = [
      getStatus("POST", `/piggy-banks/${id}/deposits`, entry),
      getStatus("POST", `/piggy-banks/${id}/withdrawals`, entry),
      getStatus("PUT", `/transactions/${investment}/piggy-bank`, {
        piggyBankId: id,
      }),
    ];
    expect(await Promise.all(attempts)).toEqual([409, 409, 409]);

    expect(await getStatus("POST", `/piggy-banks/${id}/unarchive`)).toBe(204);
    await deposit(id, 10);
    expect(await getTotals(id)).toEqual([110, 30, 80]);
  });
});

it("o histórico vem do mais recente ao mais antigo", async () => {
  const id = await createPiggyBank();
  await deposit(id, 100, "2026-05-02");
  await deposit(id, 200, "2026-06-20");
  await withdraw(id, 50, "2026-06-05");
  const { transactions } = await getDetails(id);
  expect(transactions.map(({ amount }) => amount)).toEqual([200, 50, 100]);
});

it("não mostra nem altera cofrinhos de outra pessoa", async () => {
  const id = await createPiggyBank();
  const investment = await deposit(id, 100);
  const url = `/piggy-banks/${id}`;
  const form = { name: "X", targetAmount: null, endDate: null };
  const entry = { amount: 10, date: DATE };
  const asBob = (
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body?: object,
  ) => getStatus(method, path, body, "user_bob");
  expect(
    await Promise.all([
      asBob("GET", url),
      asBob("PUT", url, form),
      asBob("DELETE", url),
      asBob("POST", `${url}/archive`),
      asBob("POST", `${url}/unarchive`),
      asBob("POST", `${url}/deposits`, entry),
      asBob("POST", `${url}/withdrawals`, entry),
      asBob("PUT", `/transactions/${investment}/piggy-bank`, {
        piggyBankId: null,
      }),
    ]),
  ).toEqual(Array(8).fill(404));
  const body = getTransactionBody({
    piggyBankId: id,
    categoryId: getCategoryId("OTHER", "user_bob"),
  });
  expect(await asBob("POST", "/transactions", body)).toBe(409);
  expect(await getTotals(id)).toEqual([100, 0, 100]);
});
