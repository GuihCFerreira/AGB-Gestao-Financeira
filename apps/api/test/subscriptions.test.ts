import {
  type Dashboard,
  formatDate,
  type Subscription,
  SubscriptionScope,
} from "@agb-finance/shared";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { generateTransactions } from "../src/modules/subscriptions/service";
import {
  asUser,
  createTestApp,
  db,
  resetDatabase,
  getCategoryId,
  withCategory,
} from "./helpers";

const app = createTestApp();
const USER_ID = "user_alice";
const { CURRENT, CURRENT_AND_NEXT, NEXT } = SubscriptionScope;

const claude = {
  name: "Claude",
  amount: 110,
  day: 10,
  categoryId: getCategoryId("EDUCATION"),
  chargeToCreditCard: true,
  creditCardId: null,
  endDate: null as string | null,
};
const edited = { ...claude, name: "Claude Max", amount: 550, day: 20 };

const setToday = (date: string) =>
  vi.setSystemTime(new Date(`${date}T12:00:00-03:00`));

// O token expira em um minuto, então é criado a cada requisição.
const request = (
  method: "GET" | "POST" | "PUT",
  url: string,
  payload?: object,
  userId = USER_ID,
) => app.inject({ method, url, payload, headers: asUser(userId) });

const listSubscriptions = async (userId = USER_ID) =>
  (await request("GET", "/subscriptions", undefined, userId)).json<
    Subscription[]
  >();

const create = async (overrides: object = {}) => {
  const response = await request("POST", "/subscriptions", {
    ...claude,
    ...overrides,
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ id: string }>().id;
};
const update = (id: string, scope: string, data: object = edited) =>
  request("PUT", `/subscriptions/${id}`, { ...data, scope });
const cancel = (id: string, scope: string) =>
  request("POST", `/subscriptions/${id}/cancel`, { scope });

/** Lançamentos no banco, como "DD/MM/AAAA nome valor". */
const getEntries = async () =>
  (await db.transaction.findMany({ orderBy: { date: "asc" } })).map(
    ({ date, name, amount }) => `${formatDate(date)} ${name} ${amount}`,
  );
const lockCurrentEntry = () =>
  db.transaction.updateMany({
    where: { referenceMonth: "2026-06" },
    data: { settledOn: "2026-06-10" },
  });

beforeEach(async () => {
  await resetDatabase();
  vi.useFakeTimers({ toFake: ["Date"] });
  setToday("2026-05-15");
});
afterEach(() => vi.useRealTimers());
afterAll(() => db.$disconnect());

/** Assinatura criada em maio, com o app aberto de novo em junho. */
const createInMayAndOpenInJune = async () => {
  const id = await create();
  setToday("2026-06-15");
  await listSubscriptions();
  expect(await getEntries()).toEqual([
    "10/05/2026 Claude 110",
    "10/06/2026 Claude 110",
  ]);
  return id;
};
const openInJuly = async () => {
  setToday("2026-07-15");
  await listSubscriptions();
};

describe("geração mensal", () => {
  it("gera o lançamento do mês atual ao cadastrar", async () => {
    await create();
    await create({ name: "Internet", chargeToCreditCard: false, day: 20 });

    expect(await getEntries()).toEqual([
      "10/05/2026 Claude 110",
      "20/05/2026 Internet 110",
    ]);
    expect(
      await db.transaction.findMany({ orderBy: { date: "asc" } }),
    ).toMatchObject([
      {
        type: "EXPENSE",
        categoryId: getCategoryId("EDUCATION"),
        paymentMethod: "CREDIT_CARD",
      },
      {
        type: "EXPENSE",
        categoryId: getCategoryId("EDUCATION"),
        paymentMethod: "OTHER",
      },
    ]);
  });

  it("não duplica, nem com execuções simultâneas", async () => {
    await create();
    setToday("2026-06-15");
    await Promise.all(
      Array.from({ length: 5 }, () => generateTransactions(db, USER_ID)),
    );
    await generateTransactions(db, USER_ID);
    expect(await getEntries()).toHaveLength(2);
  });

  it("não recria um lançamento excluído pela tela de transações", async () => {
    await create();
    await db.transaction.deleteMany();
    expect(await listSubscriptions()).toMatchObject([
      { currentTransaction: null },
    ]);
    expect(await getEntries()).toEqual([]);
  });

  it("gera também os meses em que o app não foi aberto", async () => {
    setToday("2026-11-15");
    await create();
    setToday("2027-02-01");
    await listSubscriptions();
    expect(await getEntries()).toEqual([
      "10/11/2026 Claude 110",
      "10/12/2026 Claude 110",
      "10/01/2027 Claude 110",
      "10/02/2027 Claude 110",
    ]);
  });

  it("usa o último dia quando o mês é mais curto", async () => {
    setToday("2026-01-15");
    await create({ day: 31 });
    setToday("2026-03-15");
    await listSubscriptions();
    expect(await getEntries()).toEqual([
      "31/01/2026 Claude 110",
      "28/02/2026 Claude 110",
      "31/03/2026 Claude 110",
    ]);
  });

  it("mostra os próximos meses como previsão, sem gravar", async () => {
    await create();
    await create({
      name: "Academia",
      amount: 90,
      categoryId: getCategoryId("HEALTH"),
    });
    const canceled = await create({ name: "Cancelada", amount: 999 });
    await cancel(canceled, CURRENT_AND_NEXT);

    const response = await request("GET", "/dashboard?year=2026&month=08");
    const dashboard = response.json<Dashboard>();
    expect(dashboard).toMatchObject({
      // Duas de maio, sem pagar, e as previsões de junho, julho e agosto.
      realBalance: 0,
      expectedBalance: -800,
      expensesTotal: 200,
      pendingExpensesTotal: 200,
      totalExpensePerCategory: [
        {
          ...withCategory("EDUCATION"),
          totalAmount: 110,
          percentageOfTotal: 55,
        },
        { ...withCategory("HEALTH"), totalAmount: 90, percentageOfTotal: 45 },
      ],
    });
    expect(dashboard.entries.map(({ status }) => status)).toEqual([
      "FORECAST",
      "FORECAST",
    ]);
    expect(await getEntries()).toHaveLength(2);
  });

  it("não soma previsão no mês atual, que já tem o lançamento", async () => {
    await create();
    const response = await request("GET", "/dashboard?year=2026&month=05");
    expect(response.json<Dashboard>()).toMatchObject({
      expensesTotal: 110,
      expectedBalance: -110,
      entries: [{ status: "PENDING" }],
    });
  });
});

describe("edição", () => {
  it.each([
    [CURRENT, "20/06/2026 Claude Max 550", "10/07/2026 Claude 110"],
    [
      CURRENT_AND_NEXT,
      "20/06/2026 Claude Max 550",
      "20/07/2026 Claude Max 550",
    ],
    [NEXT, "10/06/2026 Claude 110", "20/07/2026 Claude Max 550"],
  ])("%s altera só os meses do alcance", async (scope, june, july) => {
    const id = await createInMayAndOpenInJune();
    expect((await update(id, scope)).statusCode).toBe(204);
    await openInJuly();
    expect(await getEntries()).toEqual(["10/05/2026 Claude 110", june, july]);
  });

  it.each([
    [CURRENT, ["EDUCATION", "OTHER", "EDUCATION"]],
    [CURRENT_AND_NEXT, ["EDUCATION", "OTHER", "OTHER"]],
    [NEXT, ["EDUCATION", "EDUCATION", "OTHER"]],
  ] as const)("a categoria segue o alcance %s", async (scope, categories) => {
    const id = await createInMayAndOpenInJune();
    await update(id, scope, { ...claude, categoryId: getCategoryId("OTHER") });
    await openInJuly();
    const entries = await db.transaction.findMany({ orderBy: { date: "asc" } });
    expect(entries.map(({ categoryId }) => categoryId)).toEqual(
      categories.map((key) => getCategoryId(key)),
    );
  });

  it("não altera um mês passado que ainda não tinha sido gerado", async () => {
    const id = await create();
    setToday("2026-07-15");
    await update(id, CURRENT_AND_NEXT);
    expect(await getEntries()).toEqual([
      "10/05/2026 Claude 110",
      "10/06/2026 Claude 110",
      "20/07/2026 Claude Max 550",
    ]);
  });

  it("com o lançamento travado, aceita só os próximos", async () => {
    const id = await createInMayAndOpenInJune();
    await lockCurrentEntry();
    expect(await listSubscriptions()).toMatchObject([
      { currentTransaction: { isLocked: true } },
    ]);

    expect((await update(id, CURRENT)).statusCode).toBe(409);
    expect((await update(id, CURRENT_AND_NEXT)).statusCode).toBe(409);
    expect(await listSubscriptions()).toMatchObject([claude]);

    expect((await update(id, NEXT)).statusCode).toBe(204);
    await openInJuly();
    expect(await getEntries()).toEqual([
      "10/05/2026 Claude 110",
      "10/06/2026 Claude 110",
      "20/07/2026 Claude Max 550",
    ]);
  });
});

describe("cancelamento", () => {
  it.each([
    [CURRENT_AND_NEXT, ["10/05/2026 Claude 110"]],
    [NEXT, ["10/05/2026 Claude 110", "10/06/2026 Claude 110"]],
  ])("%s mantém só os lançamentos certos", async (scope, entries) => {
    const id = await createInMayAndOpenInJune();
    expect((await cancel(id, scope)).statusCode).toBe(204);
    await openInJuly();
    expect(await getEntries()).toEqual(entries);
    expect(await listSubscriptions()).toMatchObject([
      { id, canceledAt: expect.any(String) },
    ]);
  });

  it("com o lançamento travado, aceita só os próximos", async () => {
    const id = await createInMayAndOpenInJune();
    await lockCurrentEntry();

    expect((await cancel(id, CURRENT_AND_NEXT)).statusCode).toBe(409);
    expect(await listSubscriptions()).toMatchObject([{ canceledAt: null }]);

    expect((await cancel(id, NEXT)).statusCode).toBe(204);
    expect(await getEntries()).toHaveLength(2);
  });

  it("não permite editar nem cancelar de novo", async () => {
    const id = await create();
    await cancel(id, NEXT);
    expect((await update(id, NEXT)).statusCode).toBe(409);
    expect((await cancel(id, NEXT)).statusCode).toBe(409);
  });
});

describe("data da última cobrança", () => {
  const getForecastTotal = async (month: string) =>
    (
      await request("GET", `/dashboard?year=2026&month=${month}`)
    ).json<Dashboard>().expensesTotal;

  it("cobra até a data, inclusive, e depois encerra", async () => {
    await create({ endDate: "2026-07-10" });
    expect(await getForecastTotal("07")).toBe(110);
    expect(await getForecastTotal("08")).toBe(0);

    setToday("2026-07-10");
    expect(await listSubscriptions()).toMatchObject([
      { endDate: "2026-07-10", isEnded: false },
    ]);
    setToday("2026-09-15");
    expect(await listSubscriptions()).toMatchObject([{ isEnded: true }]);
    expect(await getEntries()).toEqual([
      "10/05/2026 Claude 110",
      "10/06/2026 Claude 110",
      "10/07/2026 Claude 110",
    ]);
  });

  it("não cobra o mês em que a data cai antes do dia da cobrança", async () => {
    await create({ endDate: "2026-06-09" });
    setToday("2026-06-15");
    await listSubscriptions();
    expect(await getEntries()).toEqual(["10/05/2026 Claude 110"]);
  });

  it.each([
    [CURRENT_AND_NEXT, ["10/05/2026 Claude 110"]],
    [NEXT, ["10/05/2026 Claude 110", "10/06/2026 Claude 110"]],
  ])(
    "antecipada para antes deste mês, %s respeita o alcance",
    async (scope, entries) => {
      const id = await createInMayAndOpenInJune();
      const data = { ...claude, endDate: "2026-05-31" };
      expect((await update(id, scope, data)).statusCode).toBe(204);
      await openInJuly();
      expect(await getEntries()).toEqual(entries);
    },
  );

  it("não remove um lançamento travado", async () => {
    const id = await createInMayAndOpenInJune();
    await lockCurrentEntry();
    const data = { ...claude, endDate: "2026-05-31" };
    expect((await update(id, CURRENT_AND_NEXT, data)).statusCode).toBe(409);
    expect(await getEntries()).toHaveLength(2);
  });

  it("não pode mudar só para este mês", async () => {
    const id = await create();
    const data = { ...claude, endDate: "2026-12-31" };
    expect((await update(id, CURRENT, data)).statusCode).toBe(409);
    expect(await listSubscriptions()).toMatchObject([{ endDate: null }]);
  });

  it("volta a cobrar se a data for removida, sem recriar meses passados", async () => {
    const id = await create({ endDate: "2026-05-31" });
    setToday("2026-07-15");
    await update(id, NEXT, claude);
    setToday("2026-08-15");
    await listSubscriptions();
    expect(await getEntries()).toEqual([
      "10/05/2026 Claude 110",
      "10/08/2026 Claude 110",
    ]);
  });
});

it("lista as ativas primeiro, por dia de cobrança", async () => {
  await cancel(await create({ name: "Cancelada", day: 1 }), NEXT);
  await create({ name: "Dia 20", day: 20 });
  await create({ name: "Dia 5", day: 5 });
  expect((await listSubscriptions()).map(({ name }) => name)).toEqual([
    "Dia 5",
    "Dia 20",
    "Cancelada",
  ]);
});

it("não expõe nem altera assinaturas de outra pessoa", async () => {
  const id = await create();
  expect(await listSubscriptions("user_bob")).toEqual([]);
  const url = `/subscriptions/${id}`;
  const responses = [
    await request("PUT", url, { ...edited, scope: NEXT }, "user_bob"),
    await request("POST", `${url}/cancel`, { scope: NEXT }, "user_bob"),
  ];
  expect(responses.map(({ statusCode }) => statusCode)).toEqual([404, 404]);
  expect(await listSubscriptions()).toMatchObject([
    { ...claude, canceledAt: null },
  ]);
});

it.each([
  { name: " " },
  { amount: 0 },
  { day: 0 },
  { day: 32 },
  { day: 1.5 },
  { categoryId: "X" },
  { chargeToCreditCard: "sim" },
  { endDate: "30/06/2026" },
])("rejeita %j", async (overrides) => {
  const payload = { ...claude, ...overrides };
  const response = await request("POST", "/subscriptions", payload);
  expect(response.statusCode).toBe(400);
});

it("rejeita alcance inválido", async () => {
  const id = await create();
  expect((await update(id, "PAST")).statusCode).toBe(400);
  // Cancelar só este mês não existe.
  expect((await cancel(id, CURRENT)).statusCode).toBe(400);
});
