import { createHmac } from "node:crypto";
import {
  type Dashboard,
  getCurrentPeriod,
  type Transaction,
} from "@finance-ai/shared";
import { subHours } from "date-fns";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  asUser,
  createTestApp,
  db,
  resetDatabase,
  WEBHOOK_SECRET,
  getCategoryId,
  withCategory,
} from "./helpers";

const app = createTestApp();
const alice = asUser("user_alice");
const bob = asUser("user_bob");
const period = getCurrentPeriod();

const body = {
  name: "Mercado",
  amount: 123.45,
  type: "EXPENSE",
  categoryId: getCategoryId("FOOD"),
  paymentMethod: "PIX",
  date: new Date().toISOString(),
  isSettled: false,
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
      app.inject({ method: "POST", url: `${url}/settle`, headers: bob }),
    ]);
    expect(responses.map(({ statusCode }) => statusCode)).toEqual([
      404, 404, 404,
    ]);
    expect(await list()).toMatchObject([{ isSettled: false }]);
  });

  it("não aceita userId no corpo", async () => {
    await create({ userId: "user_bob" });
    expect(await list(bob)).toEqual([]);
  });

  it("marca como paga e não desfaz ao editar", async () => {
    const { id, isSettled } = await create();
    expect(isSettled).toBe(false);
    const response = await app.inject({
      method: "POST",
      url: `/transactions/${id}/settle`,
      headers: alice,
    });
    expect(response.statusCode).toBe(204);
    await app.inject({
      method: "PUT",
      url: `/transactions/${id}`,
      headers: alice,
      payload: body,
    });
    expect(await list()).toMatchObject([{ id, isSettled: true }]);
  });

  it("um investimento já nasce no saldo e, se virar despesa, vale a escolha", async () => {
    const { id, isSettled } = await create({
      type: "INVESTMENT",
      categoryId: getCategoryId("OTHER"),
    });
    expect(isSettled).toBe(true);
    const update = (isSettled: boolean) =>
      app.inject({
        method: "PUT",
        url: `/transactions/${id}`,
        headers: alice,
        payload: { ...body, isSettled },
      });
    await update(false);
    expect(await list()).toMatchObject([{ type: "EXPENSE", isSettled: false }]);
    await update(true);
    expect(await list()).toMatchObject([{ type: "EXPENSE", isSettled: true }]);
  });

  it("um depósito já nasce recebido e, se virar despesa, fica em aberto", async () => {
    const deposit = {
      type: "DEPOSIT",
      categoryId: getCategoryId("REIMBURSEMENT"),
    };
    const { id } = await create(deposit);
    expect(await list()).toMatchObject([{ ...deposit, isSettled: true }]);

    const update = (payload: object) =>
      app.inject({
        method: "PUT",
        url: `/transactions/${id}`,
        headers: alice,
        payload: { ...body, ...payload },
      });
    expect(
      (await update({ categoryId: getCategoryId("REIMBURSEMENT") })).statusCode,
    ).toBe(409);
    expect((await update({})).statusCode).toBe(204);
    expect(await list()).toMatchObject([{ type: "EXPENSE", isSettled: false }]);
    await update(deposit);
    expect(await list()).toMatchObject([{ ...deposit, isSettled: true }]);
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
    { isSettled: "sim" },
    { categoryId: "" },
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
  const getDashboard = (query: Record<string, string>) =>
    app.inject({ url: "/dashboard", query, headers: alice });

  it("soma só o mês e o usuário pedidos", async () => {
    await create({
      type: "DEPOSIT",
      categoryId: getCategoryId("SALARY"),
      amount: 1000,
    });
    await create({ amount: 150 });
    await create({ amount: 50, categoryId: getCategoryId("HEALTH") });
    await create({
      type: "INVESTMENT",
      categoryId: getCategoryId("OTHER"),
      amount: 300,
    });
    await create({ amount: 999, date: "2020-01-15T12:00:00.000Z" });
    await create(
      { amount: 999, categoryId: getCategoryId("FOOD", "user_bob") },
      bob,
    );

    const response = await getDashboard(period);
    const dashboard = response.json<Dashboard>();
    expect(dashboard).toMatchObject({
      // A despesa de 2020 continua em aberto, e por isso passa para este mês.
      realBalance: 700,
      expectedBalance: -499,
      depositsTotal: 1000,
      expensesTotal: 200,
      investmentsTotal: 300,
      typesPercentage: { DEPOSIT: 67, EXPENSE: 13, INVESTMENT: 20 },
      totalExpensePerCategory: [
        { ...withCategory("FOOD"), totalAmount: 150, percentageOfTotal: 75 },
        { ...withCategory("HEALTH"), totalAmount: 50, percentageOfTotal: 25 },
      ],
    });
    expect(dashboard.entries).toHaveLength(4);
  });

  it("separa o mesmo mês de anos diferentes", async () => {
    await create({ amount: 10, date: "2020-01-15T12:00:00.000Z" });
    await create({ amount: 20, date: "2021-01-15T12:00:00.000Z" });

    const response = await getDashboard({ year: "2020", month: "01" });
    expect(response.json<Dashboard>()).toMatchObject({
      expensesTotal: 10,
      expectedBalance: -10,
    });
  });

  it.each([
    { year: "2026", month: "13" },
    { year: "26", month: "01" },
    { year: "", month: "01" },
  ])("rejeita período inválido %j", async (query) => {
    expect((await getDashboard(query)).statusCode).toBe(400);
  });
});

describe("relatório de IA", () => {
  const createReport = (headers = alice, payload = period) =>
    app.inject({
      method: "POST",
      url: "/ai-reports",
      headers,
      payload,
    });

  const FULL_QUOTA = { remaining: 3, renewsAt: null, lastReport: null };
  const getQuota = async (headers = alice) =>
    (await app.inject({ url: "/ai-reports/quota", headers })).json();
  /** Passa o tempo, mudando a data do que já foi gerado. */
  const passHours = async (hours: number) => {
    for (const { id, cycleStartedAt } of await db.aiReport.findMany()) {
      await db.aiReport.update({
        where: { id },
        data: {
          cycleStartedAt: cycleStartedAt && subHours(cycleStartedAt, hours),
        },
      });
    }
  };

  it("libera um relatório e mais dois, e só volta 24h depois do primeiro", async () => {
    expect(await getQuota()).toEqual(FULL_QUOTA);
    const first = await createReport();
    expect(first.statusCode).toBe(200);
    expect(first.json().report).toContain("Relatório de exemplo");
    const { remaining, renewsAt } = await getQuota();
    expect(remaining).toBe(2);

    await passHours(20);
    expect((await createReport()).statusCode).toBe(200);
    expect((await getQuota()).remaining).toBe(1);
    expect((await createReport()).statusCode).toBe(200);
    // As novas tentativas não adiam a renovação.
    expect(await getQuota()).toMatchObject({
      remaining: 0,
      renewsAt: subHours(renewsAt, 20).toISOString(),
    });
    const refused = await createReport();
    expect(refused.statusCode).toBe(429);
    expect(refused.json().error).toMatch(
      /O próximo libera em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}\.$/,
    );
    expect((await createReport(bob)).statusCode).toBe(200);

    await passHours(3.9);
    expect((await createReport()).statusCode).toBe(429);
    await passHours(0.2);
    // Os últimos foram há 4h, mas a cota volta inteira.
    expect(await getQuota()).toEqual(FULL_QUOTA);
    expect((await createReport()).statusCode).toBe(200);
    expect((await createReport()).statusCode).toBe(200);
    expect((await createReport()).statusCode).toBe(200);
    expect((await createReport()).statusCode).toBe(429);
  });

  it("não passa do limite com pedidos simultâneos", async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => createReport()),
    );
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([
      200, 200, 200, 429, 429,
    ]);
  });

  it("devolve o último relatório só quando a cota acaba", async () => {
    await createReport();
    await createReport();
    expect((await getQuota()).lastReport).toBeNull();
    const last = await createReport(alice, { year: "2026", month: "02" });
    expect(last.json()).toMatchObject({ referenceMonth: "2026-02" });
    expect((await getQuota()).lastReport).toEqual(last.json());
    expect((await getQuota(bob)).lastReport).toBeNull();

    await passHours(24.1);
    expect(await getQuota()).toEqual(FULL_QUOTA);
  });

  it("ignora o que está sendo gerado e os que não têm o texto salvo", async () => {
    const reserve = () =>
      db.aiReport.create({
        data: { userId: "user_alice", cycleStartedAt: new Date() },
      });
    await reserve();
    const saved = await createReport();
    await reserve();
    expect((await getQuota()).lastReport).toEqual(saved.json());

    await db.aiReport.updateMany({ data: { content: null } });
    expect(await getQuota()).toMatchObject({ remaining: 0, lastReport: null });
  });

  it("não conta os relatórios anteriores a essa regra", async () => {
    await db.aiReport.createMany({
      data: Array.from({ length: 5 }, () => ({ userId: "user_alice" })),
    });
    expect((await getQuota()).remaining).toBe(3);
  });

  describe("com a chave da IA", () => {
    const aiApp = createTestApp({ OPENROUTER_API_KEY: "sk-teste" });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });
    afterAll(() => aiApp.close());

    const askReport = async (answer: Response) => {
      const ask = vi.fn<typeof fetch>(async () => answer);
      vi.stubGlobal("fetch", ask);
      const response = await aiApp.inject({
        method: "POST",
        url: "/ai-reports",
        headers: alice,
        payload: period,
      });
      return { response, ask };
    };

    it("envia as transações ao modelo padrão e devolve o texto", async () => {
      await create({ name: "Segredo" });
      const content = "### Resumo\n\nTudo certo.";
      const { response, ask } = await askReport(
        Response.json({ choices: [{ message: { content } }] }),
      );
      expect(response.statusCode).toBe(200);
      expect(response.json().report).toBe(content);
      expect(ask).toHaveBeenCalledOnce();
      const { model, messages } = JSON.parse(
        String(ask.mock.calls[0]![1]!.body),
      );
      expect(model).toBe("openai/gpt-6-luna");
      expect(messages.at(-1).content).toMatch(
        /-EXPENSE-R\$123\.45-Alimentação-PENDENTE$/,
      );
      expect(messages.at(-1).content).not.toContain("Segredo");
    });

    it.each([
      ["recusa a chamada", Response.json({}, { status: 401 }), 401],
      [
        "falha no meio da resposta",
        Response.json({ error: { code: 503, message: "R$123.45" } }),
        503,
      ],
      [
        "devolve uma resposta vazia",
        Response.json({ choices: [{ message: { content: "" } }] }),
        200,
      ],
    ])(
      "se a IA %s, avisa, devolve a cota e registra só o status e o modelo",
      async (_name, answer, status) => {
        await create();
        const logError = vi.spyOn(aiApp.log, "error");
        const { response } = await askReport(answer);
        expect(response.statusCode).toBe(502);
        expect(response.json()).toEqual({
          error:
            "A IA não conseguiu gerar o relatório agora. Tente de novo em alguns minutos.",
        });
        expect(await getQuota()).toEqual(FULL_QUOTA);
        expect(logError.mock.calls).toEqual([
          [{ model: "openai/gpt-6-luna", status }, expect.any(String)],
        ]);
      },
    );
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
    await create({ categoryId: getCategoryId("FOOD", "user_bob") }, bob);
    await app.inject({
      method: "POST",
      url: "/subscriptions",
      headers: alice,
      payload: {
        name: "Claude",
        amount: 110,
        day: 10,
        categoryId: getCategoryId("OTHER"),
        chargeToCreditCard: true,
        creditCardId: null,
        endDate: null,
      },
    });
    const card = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: alice,
      payload: { name: "Nubank", institution: null, closingDay: 25, dueDay: 5 },
    });
    await app.inject({
      method: "POST",
      url: "/purchases",
      headers: alice,
      payload: {
        name: "TV",
        amount: 100,
        categoryId: getCategoryId("OTHER"),
        creditCardId: card.json().id,
        date: "2026-01-10",
        installments: 2,
        amountType: "TOTAL",
      },
    });
    expect(await db.purchase.count()).toBe(1);
    const receivable = await app.inject({
      method: "POST",
      url: "/receivables",
      headers: alice,
      payload: {
        name: "TV",
        totalAmount: null,
        expense: {
          type: "PURCHASE",
          id: (await db.purchase.findFirstOrThrow()).id,
        },
        split: "EQUAL",
        includesMe: true,
        myName: "Alice",
        people: [{ name: "Ana", amount: null }],
      },
    });
    const { id: personId, receivableId } =
      await db.receivablePerson.findFirstOrThrow();
    expect(receivable.json()).toEqual({ id: receivableId });
    await app.inject({
      method: "POST",
      url: `/receivables/${receivableId}/people/${personId}/payment`,
      headers: alice,
      payload: { date: "2026-01-10", deposit: true },
    });
    await db.aiPlanGeneration.create({
      data: { userId: "user_alice", cycleStartedAt: new Date() },
    });
    expect((await sendUserDeleted(WEBHOOK_SECRET)).statusCode).toBe(200);
    expect(await db.aiPlanGeneration.count()).toBe(0);
    // Antes de listar, porque um novo acesso cria as iniciais de novo.
    const where = { userId: "user_alice" };
    expect(await db.category.count({ where })).toBe(0);
    expect(await list()).toEqual([]);
    expect(await db.subscription.count()).toBe(0);
    expect(await db.purchase.count()).toBe(0);
    expect(await db.creditCard.count()).toBe(0);
    expect(await db.receivable.count()).toBe(0);
    expect(await db.receivablePerson.count()).toBe(0);
    expect(await list(bob)).toHaveLength(1);
  });

  it("rejeita assinatura inválida", async () => {
    await create();
    const wrongSecret = `whsec_${Buffer.from("outro-segredo").toString("base64")}`;
    expect((await sendUserDeleted(wrongSecret)).statusCode).toBe(400);
    expect(await list()).toHaveLength(1);
  });
});
