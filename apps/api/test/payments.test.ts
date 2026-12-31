import {
  type Dashboard,
  type Invoice,
  PurchaseScope,
  type Subscription,
  SubscriptionScope,
  type Transaction,
} from "@finance-ai/shared";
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
  getCategoryId,
  withCategory,
} from "./helpers";

const app = createTestApp();
const USER_ID = "user_alice";
const { CURRENT_AND_NEXT, NEXT } = SubscriptionScope;

const setToday = (date: string) =>
  vi.setSystemTime(new Date(`${date}T12:00:00-03:00`));

const request = (
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  payload?: object,
  userId = USER_ID,
) => app.inject({ method, url, payload, headers: asUser(userId) });

const createWith = async (url: string, payload: object) => {
  const response = await request("POST", url, payload);
  expect(response.statusCode).toBe(201);
  return response.json<{ id: string }>().id;
};

// Fecha dia 25 e vence dia 5. No dia 15/06, a fatura aberta é a de julho.
const createCard = (name = "Nubank") =>
  createWith("/credit-cards", {
    name,
    institution: null,
    closingDay: 25,
    dueDay: 5,
  });
const purchase = {
  name: "Mercado",
  amount: 1000,
  categoryId: getCategoryId("FOOD"),
  date: "2026-06-10",
  installments: 1,
  amountType: "TOTAL",
};
const createPurchase = (creditCardId: string, overrides: object = {}) =>
  createWith("/purchases", { ...purchase, creditCardId, ...overrides });
const subscription = {
  name: "Claude",
  amount: 100,
  day: 10,
  categoryId: getCategoryId("EDUCATION"),
  chargeToCreditCard: true,
  endDate: null,
};
const createSubscription = (creditCardId: string) =>
  createWith("/subscriptions", { ...subscription, creditCardId });
const createTransaction = (overrides: object = {}) =>
  createWith("/transactions", {
    name: "Salário",
    amount: 5000,
    type: "DEPOSIT",
    categoryId: getCategoryId("SALARY"),
    paymentMethod: "PIX",
    date: "2026-06-05T12:00:00.000Z",
    isSettled: true,
    ...overrides,
  });

const pay = async (
  cardId: string,
  amount: number,
  { month = "2026-07", date = "2026-06-15", userId = USER_ID } = {},
) => {
  const url = `/credit-cards/${cardId}/invoices/${month}/payments`;
  return (await request("POST", url, { amount, date }, userId)).statusCode;
};
const getInvoice = async (cardId: string, month = "2026-07") =>
  (
    await request("GET", `/credit-cards/${cardId}/invoices/${month}`)
  ).json<Invoice>();
const getDashboard = async (month = "07") =>
  (
    await request("GET", `/dashboard?year=2026&month=${month}`)
  ).json<Dashboard>();
const getBalances = async (month?: string) => {
  const { realBalance, expectedBalance } = await getDashboard(month);
  return [realBalance, expectedBalance];
};
/** Itens da home, como "situação valor". */
const getEntries = async (month?: string) =>
  (await getDashboard(month)).entries
    .map(({ status, amount }) => `${status} ${amount}`)
    .sort();

beforeEach(async () => {
  await resetDatabase();
  vi.useFakeTimers({ toFake: ["Date"] });
  setToday("2026-06-15");
});
afterEach(() => vi.useRealTimers());
afterAll(() => db.$disconnect());

describe("pagamento da fatura", () => {
  it("cada parcial gera um pago e mantém um único em aberto", async () => {
    const card = await createCard();
    await createPurchase(card, { amount: 600 });
    await createPurchase(card, {
      amount: 400,
      categoryId: getCategoryId("HEALTH"),
    });
    expect(await getEntries()).toEqual(["PENDING 1000"]);

    expect(await pay(card, 200)).toBe(201);
    expect(await getEntries()).toEqual(["PENDING 800", "SETTLED 200"]);

    expect(await pay(card, 500)).toBe(201);
    expect(await getEntries()).toEqual([
      "PENDING 300",
      "SETTLED 200",
      "SETTLED 500",
    ]);
    expect(await getInvoice(card)).toMatchObject({
      total: 1000,
      paidTotal: 700,
      openTotal: 300,
      payments: [{ amount: 200, date: "2026-06-15" }, { amount: 500 }],
    });

    expect(await pay(card, 300)).toBe(201);
    expect(await getEntries()).toEqual([
      "SETTLED 200",
      "SETTLED 300",
      "SETTLED 500",
    ]);
  });

  it("leva da home para a fatura", async () => {
    const card = await createCard();
    await createPurchase(card);
    await pay(card, 200);
    const { entries } = await getDashboard();
    const invoice = { creditCardId: card, month: "2026-07" };
    expect(entries).toMatchObject([
      { name: "Fatura Nubank", status: "PENDING", invoice },
      { name: "Fatura Nubank", status: "SETTLED", invoice },
    ]);
  });

  it("não aceita mais do que o saldo em aberto", async () => {
    const card = await createCard();
    await createPurchase(card, { amount: 100.1 });
    expect(await pay(card, 100.11)).toBe(409);
    expect(await pay(card, 60)).toBe(201);
    expect(await pay(card, 40.11)).toBe(409);
    expect(await pay(card, 40.1)).toBe(201);
    expect(await pay(card, 0.01)).toBe(409);
    expect(await getInvoice(card)).toMatchObject({ openTotal: 0 });
  });

  it("nem com pagamentos simultâneos", async () => {
    const card = await createCard();
    await createPurchase(card);
    const statuses = await Promise.all(
      Array.from({ length: 4 }, () => pay(card, 600)),
    );
    expect(statuses.sort()).toEqual([201, 409, 409, 409]);
  });

  it("rejeita valor zerado, data futura e fatura futura", async () => {
    const card = await createCard();
    await createPurchase(card, { installments: 2 });
    expect(await pay(card, 0)).toBe(400);
    expect(await pay(card, 0.001)).toBe(400);
    expect(await pay(card, 10, { date: "2026-06-16" })).toBe(400);
    expect(await pay(card, 10, { month: "2026-08" })).toBe(409);
  });

  it("não paga a fatura de outra pessoa", async () => {
    const card = await createCard();
    await createPurchase(card);
    expect(await pay(card, 10, { userId: "user_bob" })).toBe(404);
  });

  it("paga uma fatura que já fechou", async () => {
    const card = await createCard();
    await createPurchase(card);
    setToday("2026-07-04");
    expect(await pay(card, 1000, { date: "2026-07-03" })).toBe(201);
    expect(await getEntries()).toEqual(["SETTLED 1000"]);
  });

  it("uma despesa nova reabre só a diferença", async () => {
    const card = await createCard();
    await createPurchase(card);
    await pay(card, 1000);
    await createPurchase(card, { name: "Farmácia", amount: 50 });
    expect(await getEntries()).toEqual(["PENDING 50", "SETTLED 1000"]);
    // Com saldo em aberto, a fatura deixa de estar travada.
    expect((await getInvoice(card)).items[0]?.purchase).toMatchObject({
      hasLocked: false,
      hasEditable: true,
    });

    await createSubscription(card);
    expect(await getEntries()).toEqual(["PENDING 150", "SETTLED 1000"]);
  });

  it("o gasto por categoria não muda com os pagamentos", async () => {
    const card = await createCard();
    await createPurchase(card, { installments: 2 });
    await createSubscription(card);
    const getSpending = async () => {
      const dashboard = await getDashboard();
      const { expensesTotal, totalExpensePerCategory } = dashboard;
      return { expensesTotal, totalExpensePerCategory };
    };
    const before = await getSpending();
    expect(before).toEqual({
      expensesTotal: 600,
      totalExpensePerCategory: [
        { ...withCategory("FOOD"), totalAmount: 500, percentageOfTotal: 83 },
        {
          ...withCategory("EDUCATION"),
          totalAmount: 100,
          percentageOfTotal: 17,
        },
      ],
    });
    await pay(card, 200);
    expect(await getSpending()).toEqual(before);
    // O pagamento de junho não vira gasto de junho.
    expect(await getDashboard("06")).toMatchObject({
      expensesTotal: 0,
      entries: [],
    });
  });

  it("mostra um item por cartão", async () => {
    await createPurchase(await createCard());
    await createPurchase(await createCard("Inter"), { amount: 30 });
    const { entries } = await getDashboard();
    expect(entries.map(({ name }) => name).sort()).toEqual([
      "Fatura Inter",
      "Fatura Nubank",
    ]);
  });
});

describe("desfazer pagamento", () => {
  const undo = async (
    cardId: string,
    index: number,
    { month = "2026-07", userId = USER_ID } = {},
  ) => {
    const { id } = (await getInvoice(cardId)).payments[index]!;
    const url = `/credit-cards/${cardId}/invoices/${month}/payments/${id}`;
    return (await request("DELETE", url, undefined, userId)).statusCode;
  };

  it("volta o valor para o saldo real e para o em aberto", async () => {
    const card = await createCard();
    await createTransaction();
    await createPurchase(card);
    const before = await getBalances();
    await pay(card, 200);
    await pay(card, 800);
    const { totalExpensePerCategory } = await getDashboard();

    expect(await undo(card, 1)).toBe(204);
    expect(await getInvoice(card)).toMatchObject({
      paidTotal: 200,
      openTotal: 800,
      payments: [{ amount: 200 }],
    });
    expect(await getEntries()).toEqual(
      expect.arrayContaining(["PENDING 800", "SETTLED 200"]),
    );

    expect(await undo(card, 0)).toBe(204);
    expect(await getBalances()).toEqual(before);
    expect((await getDashboard()).totalExpensePerCategory).toEqual(
      totalExpensePerCategory,
    );
  });

  it("destrava a fatura aberta e deixa pagar o valor certo", async () => {
    const card = await createCard();
    const id = await createPurchase(card);
    await pay(card, 1000);
    const url = `/purchases/${id}?scope=${PurchaseScope.ALL}`;
    expect((await request("DELETE", url)).statusCode).toBe(409);

    expect(await undo(card, 0)).toBe(204);
    expect(await pay(card, 100)).toBe(201);
    expect(await undo(card, 0)).toBe(204);
    expect((await request("DELETE", url)).statusCode).toBe(204);
  });

  it("em uma fatura fechada, as compras continuam travadas", async () => {
    const card = await createCard();
    const id = await createPurchase(card);
    setToday("2026-07-04");
    await pay(card, 1000, { date: "2026-07-03" });
    expect(await undo(card, 0)).toBe(204);
    expect((await getInvoice(card)).openTotal).toBe(1000);
    const url = `/purchases/${id}?scope=${PurchaseScope.ALL}`;
    expect((await request("DELETE", url)).statusCode).toBe(409);
  });

  it("não desfaz o de outra pessoa nem pela fatura errada", async () => {
    const card = await createCard();
    await createPurchase(card);
    await pay(card, 200);
    expect(await undo(card, 0, { userId: "user_bob" })).toBe(404);
    expect(await undo(card, 0, { month: "2026-08" })).toBe(404);
    expect((await getInvoice(card)).paidTotal).toBe(200);
  });
});

describe("fatura totalmente paga", () => {
  it("não deixa mudar nem excluir a compra", async () => {
    const card = await createCard();
    const id = await createPurchase(card);
    await pay(card, 1000);
    const update = await request("PUT", `/purchases/${id}`, {
      ...purchase,
      creditCardId: card,
      amount: 2000,
      scope: PurchaseScope.ALL,
    });
    const remove = await request("DELETE", `/purchases/${id}?scope=ALL`);
    expect([update.statusCode, remove.statusCode]).toEqual([409, 409]);
    expect(await getInvoice(card)).toMatchObject({
      total: 1000,
      items: [{ purchase: { hasLocked: true, hasEditable: false } }],
    });
  });

  it("mantém a parcela paga e muda só as próximas", async () => {
    const card = await createCard();
    const id = await createPurchase(card, { installments: 3, amount: 300 });
    await pay(card, 100);
    const response = await request("DELETE", `/purchases/${id}?scope=ALL`);
    expect(response.statusCode).toBe(204);
    expect(await getInvoice(card)).toMatchObject({ total: 100, openTotal: 0 });
    expect(await getInvoice(card, "2026-08")).toMatchObject({ total: 0 });
  });

  it("não é alterada pela assinatura", async () => {
    const card = await createCard();
    const id = await createSubscription(card);
    await pay(card, 100);
    const subscriptions = (await request("GET", "/subscriptions")).json<
      Subscription[]
    >();
    expect(subscriptions).toMatchObject([
      { currentTransaction: { isLocked: true } },
    ]);

    const update = (scope: string) =>
      request("PUT", `/subscriptions/${id}`, {
        ...subscription,
        creditCardId: card,
        amount: 150,
        scope,
      });
    const cancel = (scope: string) =>
      request("POST", `/subscriptions/${id}/cancel`, { scope });
    expect((await update(CURRENT_AND_NEXT)).statusCode).toBe(409);
    expect((await cancel(CURRENT_AND_NEXT)).statusCode).toBe(409);

    expect((await update(NEXT)).statusCode).toBe(204);
    expect(await getInvoice(card)).toMatchObject({ total: 100 });
    expect(await getInvoice(card, "2026-08")).toMatchObject({ total: 150 });
    expect((await cancel(NEXT)).statusCode).toBe(204);
    expect(await getInvoice(card)).toMatchObject({ total: 100 });
  });
});

describe("fatura com pagamento parcial", () => {
  it("continua aceitando edição da compra e da assinatura", async () => {
    const card = await createCard();
    const purchaseId = await createPurchase(card);
    const subscriptionId = await createSubscription(card);
    await pay(card, 200);
    const responses = [
      await request("PUT", `/purchases/${purchaseId}`, {
        ...purchase,
        creditCardId: card,
        amount: 800,
        scope: PurchaseScope.ALL,
      }),
      await request("PUT", `/subscriptions/${subscriptionId}`, {
        ...subscription,
        creditCardId: card,
        amount: 50,
        scope: CURRENT_AND_NEXT,
      }),
    ];
    expect(responses.map(({ statusCode }) => statusCode)).toEqual([204, 204]);
    expect(await getInvoice(card)).toMatchObject({
      total: 850,
      paidTotal: 200,
      openTotal: 650,
    });
  });

  it("não pode ficar com total menor que o valor pago", async () => {
    const card = await createCard();
    const other = await createCard("Inter");
    const purchaseId = await createPurchase(card);
    const subscriptionId = await createSubscription(card);
    await pay(card, 1050);
    const updatePurchase = (changes: object) =>
      request("PUT", `/purchases/${purchaseId}`, {
        ...purchase,
        creditCardId: card,
        scope: PurchaseScope.ALL,
        ...changes,
      });
    const responses = [
      await updatePurchase({ amount: 900 }),
      await updatePurchase({ creditCardId: other }),
      await request("DELETE", `/purchases/${purchaseId}?scope=ALL`),
      await request("POST", `/subscriptions/${subscriptionId}/cancel`, {
        scope: CURRENT_AND_NEXT,
      }),
    ];
    expect(responses.map(({ statusCode }) => statusCode)).toEqual([
      409, 409, 409, 409,
    ]);
    expect(await getInvoice(card)).toMatchObject({ total: 1100 });
    expect(await getInvoice(other)).toMatchObject({ total: 0 });
  });
});

describe("saldos", () => {
  it("batem com o exemplo da fatura de R$ 1.000", async () => {
    await createTransaction();
    const card = await createCard();
    await createPurchase(card);
    expect(await getBalances()).toEqual([5000, 4000]);
    await pay(card, 200);
    expect(await getBalances()).toEqual([4800, 4000]);
    await pay(card, 800);
    expect(await getBalances()).toEqual([4000, 4000]);
  });

  it("depósitos e investimentos contam direto no real, e despesas depois de pagas", async () => {
    await createTransaction({ isSettled: false });
    const rent = await createTransaction({
      name: "Aluguel",
      type: "EXPENSE",
      categoryId: getCategoryId("HOUSING"),
      amount: 1500,
      isSettled: false,
    });
    await createTransaction({
      name: "Tesouro",
      type: "INVESTMENT",
      amount: 500,
      isSettled: false,
    });
    expect(await getBalances("06")).toEqual([4500, 3000]);
    expect((await getDashboard("06")).pendingExpensesTotal).toBe(1500);
    await request("POST", `/transactions/${rent}/settle`);
    expect(await getBalances("06")).toEqual([3000, 3000]);
    expect((await getDashboard("06")).pendingExpensesTotal).toBe(0);
  });

  it("a sobra passa para o mês seguinte", async () => {
    await createTransaction();
    await createTransaction({
      name: "Aluguel",
      type: "EXPENSE",
      categoryId: getCategoryId("HOUSING"),
      amount: 1500,
      date: "2026-07-05T12:00:00.000Z",
      isSettled: false,
    });
    expect(await getBalances("05")).toEqual([0, 0]);
    expect(await getBalances("06")).toEqual([5000, 5000]);
    expect(await getBalances("07")).toEqual([5000, 3500]);
    expect(await getBalances("08")).toEqual([5000, 3500]);
  });

  it("depósitos e investimentos futuros entram no real do mês deles", async () => {
    const date = "2026-07-05T12:00:00.000Z";
    await createTransaction({ date });
    await createTransaction({ date, type: "INVESTMENT", amount: 500 });
    expect(await getBalances("06")).toEqual([0, 0]);
    expect(await getBalances("07")).toEqual([4500, 4500]);
  });

  it("uma despesa paga adiantada sai do real quando é marcada", async () => {
    await createTransaction({
      type: "EXPENSE",
      categoryId: getCategoryId("HOUSING"),
      date: "2026-07-05T12:00:00.000Z",
    });
    expect(await getBalances("05")).toEqual([0, 0]);
    expect(await getBalances("06")).toEqual([-5000, -5000]);
  });

  it("uma fatura vencida sem pagar continua no previsto", async () => {
    const card = await createCard();
    await createPurchase(card);
    setToday("2026-08-10");
    expect(await getBalances("08")).toEqual([0, -1000]);
    await pay(card, 400, { date: "2026-08-10" });
    // Em julho, nada tinha sido pago ainda.
    expect(await getBalances("07")).toEqual([0, -1000]);
    expect(await getBalances("08")).toEqual([-400, -1000]);
  });

  it("itens do cartão não são marcados como pagos um a um", async () => {
    const card = await createCard();
    await createPurchase(card);
    const [item] = (await request("GET", "/transactions")).json<
      Transaction[]
    >();
    const response = await request("POST", `/transactions/${item?.id}/settle`);
    expect(response.statusCode).toBe(409);
  });
});
