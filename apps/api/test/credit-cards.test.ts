import {
  type CreditCard,
  type Dashboard,
  type Invoice,
  PurchaseScope,
  type Subscription,
  SubscriptionScope,
  type Transaction,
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
import {
  asUser,
  createTestApp,
  db,
  resetDatabase,
  getCategoryId,
} from "./helpers";

const app = createTestApp();
const USER_ID = "user_alice";
const { ALL, NEXT } = PurchaseScope;

// Fecha dia 25 e vence dia 5 do mês seguinte. No dia 15/06, a fatura aberta é
// a de julho.
const nubank = {
  name: "Nubank",
  institution: null as string | null,
  closingDay: 25,
  dueDay: 5,
};
const tv = {
  name: "TV",
  amount: 100,
  categoryId: getCategoryId("OTHER"),
  date: "2026-06-10",
  installments: 3,
  amountType: "TOTAL",
};
const claude = {
  name: "Claude",
  amount: 110,
  day: 10,
  categoryId: getCategoryId("EDUCATION"),
  chargeToCreditCard: true,
  creditCardId: null as string | null,
  endDate: null,
};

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
const createCard = (overrides: object = {}) =>
  createWith("/credit-cards", { ...nubank, ...overrides });
const createPurchase = (creditCardId: string, overrides: object = {}) =>
  createWith("/purchases", { ...tv, creditCardId, ...overrides });
const listCards = async () =>
  (await request("GET", "/credit-cards")).json<CreditCard[]>();
const getInvoice = async (cardId: string, month: string) => {
  const url = `/credit-cards/${cardId}/invoices/${month}`;
  const response = await request("GET", url);
  expect(response.statusCode).toBe(200);
  return response.json<Invoice>();
};
/** Parcelas no banco, como "AAAA-MM nome valor". */
const getInstallments = async () =>
  (
    await db.transaction.findMany({
      where: { purchaseId: { not: null } },
      orderBy: { invoiceMonth: "asc" },
    })
  ).map(
    ({ invoiceMonth, name, amount }) => `${invoiceMonth} ${name} ${amount}`,
  );

beforeEach(async () => {
  await resetDatabase();
  vi.useFakeTimers({ toFake: ["Date"] });
  setToday("2026-06-15");
});
afterEach(() => vi.useRealTimers());
afterAll(() => db.$disconnect());

describe("cartões", () => {
  it("cria, lista e atualiza", async () => {
    expect(await listCards()).toEqual([]);
    const id = await createCard();
    const changes = { ...nubank, institution: " Nu ", dueDay: 6 };
    const response = await request("PUT", `/credit-cards/${id}`, changes);
    expect(response.statusCode).toBe(204);
    expect(await listCards()).toEqual([
      { ...nubank, id, institution: "Nu", dueDay: 6, hasTransactions: false },
    ]);
  });

  it("não aceita dois cartões com o mesmo nome", async () => {
    await createCard();
    const other = await createCard({ name: "Inter" });
    const name = " nubank ";
    const responses = [
      await request("POST", "/credit-cards", { ...nubank, name }),
      await request("PUT", `/credit-cards/${other}`, { ...nubank, name }),
    ];
    expect(responses.map(({ statusCode }) => statusCode)).toEqual([409, 409]);

    // Outra pessoa pode usar o mesmo nome.
    const bob = await request("POST", "/credit-cards", nubank, "user_bob");
    expect(bob.statusCode).toBe(201);
  });

  it("lista primeiro o último acessado", async () => {
    const first = await createCard();
    setToday("2026-06-16");
    await createCard({ name: "Inter" });
    expect((await listCards())[0]?.name).toBe("Inter");
    setToday("2026-06-17");
    await getInvoice(first, "2026-07");
    expect((await listCards())[0]?.name).toBe("Nubank");
  });

  it("com lançamentos, só muda o nome e a instituição", async () => {
    const id = await createCard();
    await createPurchase(id);
    const update = async (changes: object) =>
      (await request("PUT", `/credit-cards/${id}`, { ...nubank, ...changes }))
        .statusCode;
    expect(await update({ closingDay: 20 })).toBe(409);
    expect(await update({ dueDay: 10 })).toBe(409);
    expect(await update({ name: "Roxinho" })).toBe(204);
    expect(await listCards()).toMatchObject([
      { name: "Roxinho", closingDay: 25, hasTransactions: true },
    ]);
  });

  it.each([{ name: " " }, { closingDay: 0 }, { dueDay: 32 }])(
    "rejeita %j",
    async (overrides) => {
      const payload = { ...nubank, ...overrides };
      const response = await request("POST", "/credit-cards", payload);
      expect(response.statusCode).toBe(400);
    },
  );

  describe("exclusão", () => {
    const deleteCard = async (id: string, userId = USER_ID) => {
      const url = `/credit-cards/${id}`;
      return (await request("DELETE", url, undefined, userId)).statusCode;
    };
    const createSubscription = (creditCardId: string, overrides = {}) =>
      createWith("/subscriptions", { ...claude, creditCardId, ...overrides });

    it("exclui um cartão sem lançamentos e mantém os outros", async () => {
      const card = await createCard();
      const other = await createCard({ name: "Inter" });
      expect(await deleteCard(card)).toBe(204);
      expect(await listCards()).toMatchObject([{ id: other }]);
      expect(await deleteCard(card)).toBe(404);
    });

    it("não exclui o cartão de outra pessoa", async () => {
      const card = await createCard();
      expect(await deleteCard(card, "user_bob")).toBe(404);
      expect(await listCards()).toHaveLength(1);
    });

    it("com lançamentos, só exclui depois que eles saem", async () => {
      const card = await createCard();
      const purchase = await createPurchase(card);
      expect(await deleteCard(card)).toBe(409);
      await request("DELETE", `/purchases/${purchase}?scope=${ALL}`);
      expect(await deleteCard(card)).toBe(204);
    });

    it("com assinatura ativa, só exclui depois que ela sai", async () => {
      const card = await createCard();
      const inter = await createCard({ name: "Inter" });
      const id = await createSubscription(inter);
      // A cobrança atual fica no Inter, e só as próximas vão para o Nubank.
      const url = `/subscriptions/${id}`;
      const change = { ...claude, creditCardId: card, scope: "NEXT" };
      expect((await request("PUT", url, change)).statusCode).toBe(204);
      expect(await deleteCard(card)).toBe(409);

      await request("POST", `${url}/cancel`, { scope: "NEXT" });
      expect(await deleteCard(card)).toBe(204);
      const subscriptions = (await request("GET", "/subscriptions")).json<
        Subscription[]
      >();
      expect(subscriptions).toMatchObject([{ id, creditCardId: null }]);
      expect((await getInvoice(inter, "2026-07")).total).toBe(110);
    });

    it("não deixa compra sem cartão em um uso simultâneo", async () => {
      for (let round = 0; round < 10; round++) {
        const id = await createCard({ name: `Cartão ${round}` });
        await Promise.all([
          deleteCard(id),
          request("POST", "/purchases", { ...tv, creditCardId: id }),
        ]);
      }
      const cards = await listCards();
      expect(cards.every(({ hasTransactions }) => hasTransactions)).toBe(true);
      expect(
        await db.transaction.count({ where: { creditCardId: null } }),
      ).toBe(0);
      expect(await db.purchase.count()).toBe(cards.length);
    });
  });

  it("não expõe nem altera dados de outra pessoa", async () => {
    const card = await createCard();
    const purchase = await createPurchase(card);
    const payload = { ...tv, creditCardId: card, scope: ALL };
    const responses = [
      await request("PUT", `/credit-cards/${card}`, nubank, "user_bob"),
      await request(
        "GET",
        `/credit-cards/${card}/invoices/2026-07`,
        undefined,
        "user_bob",
      ),
      await request("POST", "/purchases", payload, "user_bob"),
      await request("PUT", `/purchases/${purchase}`, payload, "user_bob"),
      await request(
        "DELETE",
        `/purchases/${purchase}?scope=ALL`,
        undefined,
        "user_bob",
      ),
      await request(
        "POST",
        "/subscriptions",
        { ...claude, creditCardId: card },
        "user_bob",
      ),
    ];
    expect(responses.map(({ statusCode }) => statusCode)).toEqual(
      responses.map(() => 404),
    );
    expect(await getInstallments()).toHaveLength(3);
  });
});

describe("compras", () => {
  it("coloca cada parcela em uma fatura consecutiva", async () => {
    const card = await createCard();
    await createPurchase(card);
    expect(await getInstallments()).toEqual([
      "2026-07 TV 33.34",
      "2026-08 TV 33.33",
      "2026-09 TV 33.33",
    ]);
    expect(await getInvoice(card, "2026-08")).toMatchObject({
      status: "FUTURE",
      closingDate: "2026-07-25T03:00:00.000Z",
      dueDate: "2026-08-05T03:00:00.000Z",
      total: 33.33,
      items: [
        {
          date: "2026-06-10T03:00:00.000Z",
          purchase: {
            date: "2026-06-10",
            installment: 2,
            installments: 3,
            totalAmount: 100,
            hasLocked: false,
            hasEditable: true,
            hasNext: true,
          },
        },
      ],
    });
  });

  it.each([
    ["2026-06-24", "2026-07"],
    ["2026-06-25", "2026-08"],
    ["2026-06-26", "2026-08"],
  ])("compra de %s entra na fatura de %s", async (date, month) => {
    await createPurchase(await createCard(), { date, installments: 1 });
    expect(await getInstallments()).toEqual([`${month} TV 100`]);
  });

  it("aceita o valor da parcela", async () => {
    const card = await createCard();
    await createPurchase(card, { amountType: "INSTALLMENT", installments: 2 });
    expect(await getInstallments()).toEqual([
      "2026-07 TV 100",
      "2026-08 TV 100",
    ]);
  });

  it("aparece nas transações, mas não pode ser alterada por lá", async () => {
    const card = await createCard();
    await createPurchase(card, { installments: 1 });
    const [transaction] = (await request("GET", "/transactions")).json<
      Transaction[]
    >();
    expect(transaction).toMatchObject({
      creditCardId: card,
      invoiceMonth: "2026-07",
      paymentMethod: "CREDIT_CARD",
    });
    const url = `/transactions/${transaction!.id}`;
    const payload = { ...transaction, amount: 1 };
    expect((await request("PUT", url, payload)).statusCode).toBe(409);
    expect((await request("DELETE", url)).statusCode).toBe(409);
    expect(await getInstallments()).toEqual(["2026-07 TV 100"]);
  });

  describe("edição e exclusão", () => {
    /** Compra em 3x com a primeira fatura fechada e a segunda aberta. */
    const createWithLocked = async () => {
      const card = await createCard();
      const id = await createPurchase(card);
      setToday("2026-07-15");
      expect(await getInvoice(card, "2026-07")).toMatchObject({
        status: "CLOSED",
        items: [{ purchase: { hasLocked: true, hasEditable: true } }],
      });
      return { card, id };
    };
    const update = async (id: string, card: string, changes: object) =>
      (
        await request("PUT", `/purchases/${id}`, {
          ...tv,
          creditCardId: card,
          scope: ALL,
          ...changes,
        })
      ).statusCode;
    const remove = async (id: string, scope: string) =>
      (await request("DELETE", `/purchases/${id}?scope=${scope}`)).statusCode;

    it("em todas, não altera a fatura fechada e mantém a soma", async () => {
      const { card, id } = await createWithLocked();
      expect(await update(id, card, { name: "TV nova", amount: 200 })).toBe(
        204,
      );
      expect(await getInstallments()).toEqual([
        "2026-07 TV 33.34",
        "2026-08 TV nova 83.33",
        "2026-09 TV nova 83.33",
      ]);
    });

    it("só nas futuras, mantém também a fatura aberta", async () => {
      const { card, id } = await createWithLocked();
      const changes = { amount: 50, amountType: "INSTALLMENT", scope: NEXT };
      expect(await update(id, card, changes)).toBe(204);
      expect(await getInstallments()).toEqual([
        "2026-07 TV 33.34",
        "2026-08 TV 33.33",
        "2026-09 TV 50",
      ]);

      // Mudar só o nome não redistribui valores diferentes entre si.
      const total = { name: "Televisão", amount: 116.67 };
      expect(await update(id, card, total)).toBe(204);
      expect(await getInstallments()).toEqual([
        "2026-07 TV 33.34",
        "2026-08 Televisão 33.33",
        "2026-09 Televisão 50",
      ]);
    });

    it("recusa um total que não cobre as parcelas mantidas", async () => {
      const { card, id } = await createWithLocked();
      expect(await update(id, card, { amount: 33.35 })).toBe(409);
      expect(await getInstallments()).toContain("2026-08 TV 33.33");
    });

    it("refaz as parcelas ao mudar data, cartão ou quantidade", async () => {
      const card = await createCard();
      const other = await createCard({
        name: "Inter",
        closingDay: 10,
        dueDay: 20,
      });
      const id = await createPurchase(card);
      const changes = { date: "2026-06-26", installments: 2 };
      expect(await update(id, card, { ...changes, scope: NEXT })).toBe(409);
      expect(await update(id, card, changes)).toBe(204);
      expect(await getInstallments()).toEqual([
        "2026-08 TV 50",
        "2026-09 TV 50",
      ]);

      expect(await update(id, other, changes)).toBe(204);
      expect((await getInvoice(card, "2026-08")).items).toEqual([]);
      expect((await getInvoice(other, "2026-07")).total).toBe(50);
    });

    it("com fatura fechada, não muda data nem quantidade", async () => {
      const { card, id } = await createWithLocked();
      expect(await update(id, card, { date: "2026-07-01" })).toBe(409);
      expect(await update(id, card, { installments: 5 })).toBe(409);
      expect(await getInstallments()).toHaveLength(3);
    });

    it("exclui sem tocar na fatura fechada", async () => {
      const { id } = await createWithLocked();
      expect(await remove(id, NEXT)).toBe(204);
      expect(await getInstallments()).toEqual([
        "2026-07 TV 33.34",
        "2026-08 TV 33.33",
      ]);
      expect(await remove(id, NEXT)).toBe(409);
      expect(await remove(id, ALL)).toBe(204);
      expect(await getInstallments()).toEqual(["2026-07 TV 33.34"]);
      expect(await remove(id, ALL)).toBe(409);
    });

    it("exclui a compra toda quando nada está travado", async () => {
      const id = await createPurchase(await createCard());
      expect(await remove(id, ALL)).toBe(204);
      expect(await db.purchase.count()).toBe(0);
      expect(await getInstallments()).toEqual([]);
    });

    it("não traz de volta as futuras excluídas", async () => {
      const card = await createCard();
      const id = await createPurchase(card);
      expect(await remove(id, NEXT)).toBe(204);
      expect(await getInvoice(card, "2026-07")).toMatchObject({
        items: [{ purchase: { installments: 1, totalAmount: 33.34 } }],
      });
    });

    it("com todas em faturas fechadas, não muda nada", async () => {
      const { card, id } = await createWithLocked();
      setToday("2026-12-15");
      expect(await update(id, card, { name: "X" })).toBe(409);
      expect(await remove(id, ALL)).toBe(409);
      expect(await getInstallments()).toHaveLength(3);
    });
  });
});

describe("assinaturas no cartão", () => {
  const getItems = async (card: string, month: string) =>
    (await getInvoice(card, month)).items.map(
      ({ name, amount, date, isForecast }) =>
        `${date.slice(0, 10)} ${name} ${amount}${isForecast ? " previsto" : ""}`,
    );
  const listSubscriptions = async () =>
    (await request("GET", "/subscriptions")).json<Subscription[]>();

  it("gera na fatura aberta e prevê as próximas, sem duplicar", async () => {
    const card = await createCard();
    await createWith("/subscriptions", { ...claude, creditCardId: card });
    expect(await getItems(card, "2026-07")).toEqual(["2026-06-10 Claude 110"]);
    expect(await getItems(card, "2026-08")).toEqual([
      "2026-07-10 Claude 110 previsto",
    ]);

    // No dia 25 a fatura seguinte abre, com a cobrança de 10/07.
    setToday("2026-06-25");
    expect(await getItems(card, "2026-08")).toEqual(["2026-07-10 Claude 110"]);
    expect(await getItems(card, "2026-07")).toEqual(["2026-06-10 Claude 110"]);

    // O dashboard de julho conta a cobrança já gerada uma vez só.
    const response = await request("GET", "/dashboard?year=2026&month=07");
    expect(response.json<Dashboard>().expensesTotal).toBe(110);
  });

  it("não gera em faturas que fecharam sem o app ser aberto", async () => {
    const card = await createCard();
    await createWith("/subscriptions", { ...claude, creditCardId: card });
    // As faturas de agosto e setembro abriram e fecharam nesse intervalo.
    setToday("2026-09-15");
    expect(await getItems(card, "2026-07")).toEqual(["2026-06-10 Claude 110"]);
    expect(await getItems(card, "2026-08")).toEqual([]);
    expect(await getItems(card, "2026-09")).toEqual([]);
    expect(await getItems(card, "2026-10")).toEqual(["2026-09-10 Claude 110"]);
    expect(await getItems(card, "2026-11")).toEqual([
      "2026-10-10 Claude 110 previsto",
    ]);
  });

  it.each([
    [24, "2026-06-24", "2026-07"],
    [25, "2026-05-25", "2026-07"],
    [26, "2026-05-26", "2026-07"],
  ])(
    "no dia %i, com fechamento no 25, a cobrança de %s é da fatura de %s",
    async (day, date, month) => {
      const card = await createCard();
      const data = { ...claude, day, creditCardId: card };
      await createWith("/subscriptions", data);
      expect(await getItems(card, month)).toEqual([`${date} Claude 110`]);
    },
  );

  it("em um mês curto, mantém uma cobrança por fatura", async () => {
    setToday("2026-02-10");
    const card = await createCard({ closingDay: 31, dueDay: 8 });
    const data = { ...claude, day: 30, creditCardId: card };
    await createWith("/subscriptions", data);
    // A cobrança e o fechamento caem os dois em 28/02.
    expect(await getItems(card, "2026-03")).toEqual(["2026-02-28 Claude 110"]);
    expect(await getItems(card, "2026-04")).toEqual([
      "2026-03-30 Claude 110 previsto",
    ]);
  });

  it("prevê no mês uma cobrança que ainda não entrou na fatura", async () => {
    const card = await createCard();
    const data = { ...claude, day: 28, creditCardId: card };
    await createWith("/subscriptions", data);
    // A fatura aberta recebeu a cobrança de 28/05. A de 28/06 é da próxima.
    const response = await request("GET", "/dashboard?year=2026&month=08");
    expect(response.json<Dashboard>()).toMatchObject({
      expensesTotal: 110,
      expectedBalance: -220,
      entries: [{ name: "Fatura Nubank", amount: 110, status: "PENDING" }],
    });
  });

  it("trava o lançamento quando a fatura fecha", async () => {
    const card = await createCard();
    const data = { ...claude, creditCardId: card };
    const id = await createWith("/subscriptions", data);
    setToday("2026-06-25");
    expect(await listSubscriptions()).toMatchObject([
      { currentTransaction: { isLocked: false } },
    ]);
    const response = await request("PUT", `/subscriptions/${id}`, {
      ...data,
      amount: 200,
      scope: SubscriptionScope.CURRENT_AND_NEXT,
    });
    expect(response.statusCode).toBe(204);
    expect(await getItems(card, "2026-07")).toEqual(["2026-06-10 Claude 110"]);
    expect(await getItems(card, "2026-08")).toEqual(["2026-07-10 Claude 200"]);
  });

  it("sair do cartão não mexe na fatura fechada", async () => {
    const card = await createCard();
    const data = { ...claude, creditCardId: card };
    const id = await createWith("/subscriptions", data);
    setToday("2026-06-26");
    const payload = { ...data, chargeToCreditCard: false, creditCardId: null };
    const scope = SubscriptionScope.NEXT;
    await request("PUT", `/subscriptions/${id}`, { ...payload, scope });

    expect(await listSubscriptions()).toMatchObject([
      { creditCardId: null, currentTransaction: { isLocked: true } },
    ]);
    const cancel = await request("POST", `/subscriptions/${id}/cancel`, {
      scope: SubscriptionScope.CURRENT_AND_NEXT,
    });
    expect(cancel.statusCode).toBe(409);
    expect(await getItems(card, "2026-07")).toEqual(["2026-06-10 Claude 110"]);
  });

  it("mudar o dia mantém uma única cobrança na fatura aberta", async () => {
    // Fecha dia 10: em 15/06, a fatura aberta é a que vence em 20/07.
    const card = await createCard({ closingDay: 10, dueDay: 20 });
    const data = { ...claude, day: 20, creditCardId: card };
    const id = await createWith("/subscriptions", data);
    expect(await getItems(card, "2026-07")).toEqual(["2026-06-20 Claude 110"]);
    await request("PUT", `/subscriptions/${id}`, {
      ...data,
      day: 5,
      scope: SubscriptionScope.CURRENT_AND_NEXT,
    });
    // A de 05/06 já teria fechado, então a da fatura aberta é a de 05/07.
    expect(await getItems(card, "2026-06")).toEqual([]);
    expect(await getItems(card, "2026-07")).toEqual(["2026-07-05 Claude 110"]);
    expect(await getItems(card, "2026-08")).toEqual([
      "2026-08-05 Claude 110 previsto",
    ]);
  });

  it("mudar o dia somente neste mês mantém os próximos no dia original", async () => {
    const card = await createCard({ closingDay: 10, dueDay: 20 });
    const data = { ...claude, day: 20, creditCardId: card };
    const id = await createWith("/subscriptions", data);
    await request("PUT", `/subscriptions/${id}`, {
      ...data,
      day: 5,
      scope: SubscriptionScope.CURRENT,
    });
    expect(await getItems(card, "2026-07")).toEqual(["2026-07-05 Claude 110"]);
    setToday("2026-07-15");
    expect(await getItems(card, "2026-08")).toEqual(["2026-07-20 Claude 110"]);
  });

  // Fecha dia 25: em 01/07, a fatura aberta é a que vence em 05/08. Ela recebe
  // a cobrança de 28/06 ou a de 10/07, conforme o dia da assinatura.
  const { CURRENT, CURRENT_AND_NEXT, NEXT: ONLY_NEXT } = SubscriptionScope;
  it.each([
    [28, 10, CURRENT, "2026-07-10", "2026-07-28"],
    [28, 10, CURRENT_AND_NEXT, "2026-07-10", "2026-08-10"],
    [28, 10, ONLY_NEXT, "2026-06-28", "2026-08-10"],
    [10, 28, CURRENT, "2026-06-28", "2026-08-10"],
    [10, 28, CURRENT_AND_NEXT, "2026-06-28", "2026-07-28"],
    [10, 28, ONLY_NEXT, "2026-07-10", "2026-07-28"],
  ])(
    "do dia %i para o %i (%s), cada fatura fica com uma cobrança",
    async (oldDay, day, scope, current, next) => {
      setToday("2026-07-01");
      const card = await createCard();
      const data = { ...claude, day: oldDay, creditCardId: card };
      const id = await createWith("/subscriptions", data);
      const update = { ...data, day, scope };
      const response = await request("PUT", `/subscriptions/${id}`, update);
      expect(response.statusCode).toBe(204);
      expect(await getItems(card, "2026-08")).toEqual([
        `${current} Claude 110`,
      ]);
      expect(await getItems(card, "2026-09")).toEqual([
        `${next} Claude 110 previsto`,
      ]);

      // A prevista é gravada quando a fatura dela abre.
      setToday("2026-07-26");
      expect(await getItems(card, "2026-08")).toEqual([
        `${current} Claude 110`,
      ]);
      expect(await getItems(card, "2026-09")).toEqual([`${next} Claude 110`]);
    },
  );

  it("desfazer a troca do dia volta às cobranças de antes", async () => {
    setToday("2026-07-01");
    const card = await createCard();
    const data = { ...claude, day: 28, creditCardId: card };
    const id = await createWith("/subscriptions", data);
    for (const day of [10, 28]) {
      const update = { ...data, day, scope: CURRENT_AND_NEXT };
      await request("PUT", `/subscriptions/${id}`, update);
    }
    expect(await getItems(card, "2026-08")).toEqual(["2026-06-28 Claude 110"]);
    expect(await getItems(card, "2026-09")).toEqual([
      "2026-07-28 Claude 110 previsto",
    ]);
  });

  it("ir a outro cartão e voltar não repete a cobrança na fatura", async () => {
    setToday("2026-07-01");
    const card = await createCard();
    const other = await createCard({
      name: "Inter",
      closingDay: 5,
      dueDay: 12,
    });
    const data = { ...claude, day: 28, creditCardId: card };
    const id = await createWith("/subscriptions", data);
    const url = `/subscriptions/${id}`;
    await request("PUT", url, {
      ...data,
      creditCardId: other,
      scope: ONLY_NEXT,
    });
    await request("PUT", url, { ...data, day: 10, scope: ONLY_NEXT });
    expect(await getItems(card, "2026-08")).toEqual(["2026-06-28 Claude 110"]);
    expect(await getItems(card, "2026-09")).toEqual([
      "2026-08-10 Claude 110 previsto",
    ]);
  });

  it("não leva o lançamento a uma fatura que já tem a cobrança", async () => {
    setToday("2026-07-01");
    const card = await createCard();
    const data = { ...claude, day: 28, creditCardId: card };
    const id = await createWith("/subscriptions", data);
    const url = `/subscriptions/${id}`;
    const outside = { ...data, day: 10, chargeToCreditCard: false };
    await request("PUT", url, { ...outside, scope: ONLY_NEXT });
    const response = await request("PUT", url, {
      ...data,
      day: 10,
      scope: CURRENT_AND_NEXT,
    });
    expect(response.statusCode).toBe(409);
    expect(await getItems(card, "2026-08")).toEqual(["2026-06-28 Claude 110"]);
  });

  it("passar para o cartão leva o lançamento atual à fatura aberta", async () => {
    const data = { ...claude, chargeToCreditCard: false };
    const id = await createWith("/subscriptions", data);
    setToday("2026-06-26");
    const card = await createCard();
    await request("PUT", `/subscriptions/${id}`, {
      ...claude,
      creditCardId: card,
      scope: SubscriptionScope.CURRENT_AND_NEXT,
    });
    expect(await getItems(card, "2026-07")).toEqual([]);
    expect(await getItems(card, "2026-08")).toEqual(["2026-07-10 Claude 110"]);
    expect(await getItems(card, "2026-09")).toEqual([
      "2026-08-10 Claude 110 previsto",
    ]);
  });

  it("liga ao primeiro cartão as assinaturas que já existiam", async () => {
    await createWith("/subscriptions", claude);
    await createWith("/subscriptions", {
      ...claude,
      name: "Internet",
      chargeToCreditCard: false,
    });
    const card = await createCard();
    await createCard({ name: "Inter" });

    expect(await getItems(card, "2026-07")).toEqual(["2026-06-10 Claude 110"]);
    const subscriptions = await listSubscriptions();
    expect(
      subscriptions.map(({ name, creditCardId }) => [name, creditCardId]),
    ).toEqual(
      expect.arrayContaining([
        ["Claude", card],
        ["Internet", null],
      ]),
    );
  });

  it("ligar ao primeiro cartão não muda a quantidade nem os valores", async () => {
    await createWith("/subscriptions", claude);
    await createWith("/subscriptions", { ...claude, name: "Spotify", day: 12 });
    setToday("2026-08-15");
    const getSaved = async () =>
      (
        await db.transaction.findMany({
          orderBy: [{ date: "asc" }, { id: "asc" }],
        })
      ).map(({ id, name, amount, categoryId, date }) => ({
        id,
        name,
        amount: amount.toNumber(),
        categoryId,
        date,
      }));
    await request("GET", "/subscriptions");
    const before = await getSaved();
    expect(before).toHaveLength(6);

    const card = await createCard();
    expect(await getSaved()).toEqual(before);
    expect(await getItems(card, "2026-07")).toHaveLength(2);
    expect(await getItems(card, "2026-08")).toHaveLength(2);
    expect(await getItems(card, "2026-09")).toHaveLength(2);
  });

  it("ligar ao primeiro cartão mantém uma cobrança por fatura em mês curto", async () => {
    setToday("2026-02-10");
    await createWith("/subscriptions", { ...claude, day: 30 });
    const card = await createCard({ closingDay: 31, dueDay: 8 });
    expect(await getItems(card, "2026-03")).toEqual(["2026-02-28 Claude 110"]);
    expect(await getItems(card, "2026-04")).toEqual([
      "2026-03-30 Claude 110 previsto",
    ]);
  });

  it("exige a escolha do cartão quando já existe algum", async () => {
    await createCard();
    const response = await request("POST", "/subscriptions", claude);
    expect(response.statusCode).toBe(409);
  });
});
