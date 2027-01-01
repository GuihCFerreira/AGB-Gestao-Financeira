import {
  type Dashboard,
  PurchaseScope,
  type Receivable,
  type ReceivableExpense,
  type ReceivableImpact,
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
  withCategory,
} from "./helpers";

const app = createTestApp();
const USER_ID = "user_alice";

const setToday = (date: string) =>
  vi.setSystemTime(new Date(`${date}T12:00:00-03:00`));

const request = (
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  payload?: object,
  userId = USER_ID,
) => app.inject({ method, url, payload, headers: asUser(userId) });

const send = async (...args: Parameters<typeof request>) =>
  (await request(...args)).statusCode;
const get = async <T>(url: string) => (await request("GET", url)).json<T>();
const createWith = async (url: string, payload: object) => {
  const response = await request("POST", url, payload);
  expect(response.statusCode, response.body).toBe(201);
  return response.json<{ id: string }>().id;
};

const snack = {
  name: "Lanche",
  amount: 100,
  type: "EXPENSE",
  categoryId: getCategoryId("FOOD"),
  paymentMethod: "DEBIT_CARD",
  date: "2026-06-10T12:00:00.000Z",
  isSettled: true,
};
const createExpense = (overrides: object = {}) =>
  createWith("/transactions", { ...snack, ...overrides });
const createCard = () =>
  createWith("/credit-cards", {
    name: "Nubank",
    institution: null,
    closingDay: 25,
    dueDay: 5,
  });
const purchase = {
  name: "Churrasco",
  amount: 100,
  categoryId: getCategoryId("FOOD"),
  date: "2026-06-10",
  installments: 3,
  amountType: "TOTAL",
};
const createPurchase = async (overrides: object = {}) => {
  const creditCardId = await createCard();
  const data = { ...purchase, creditCardId, ...overrides };
  return { creditCardId, data, id: await createWith("/purchases", data) };
};

const person = (name: string, amount: number | null = null) => ({
  name,
  amount,
});
const form = {
  name: "Lanche",
  totalAmount: 100 as number | null,
  expense: null as { type: string; id: string } | null,
  split: "EQUAL",
  includesMe: true,
  myName: "Eu",
  people: [person("João"), person("Ana")] as object[],
};
const create = (overrides: Partial<typeof form> = {}) =>
  createWith("/receivables", { ...form, ...overrides });
const createLinked = (
  type: "TRANSACTION" | "PURCHASE",
  id: string,
  overrides: Partial<typeof form> = {},
) => create({ totalAmount: null, expense: { type, id }, ...overrides });
const manual = (...amounts: number[]) => ({
  split: "MANUAL",
  people: amounts.map((amount, index) => person(`Pessoa ${index}`, amount)),
});

const read = (id: string) => get<Receivable>(`/receivables/${id}`);
const getDashboard = (month = "06") =>
  get<Dashboard>(`/dashboard?year=2026&month=${month}`);
const getBalances = async (month?: string) => {
  const { realBalance, expectedBalance } = await getDashboard(month);
  return [realBalance, expectedBalance];
};
const getCategories = async (month?: string) =>
  Object.fromEntries(
    (await getDashboard(month)).totalExpensePerCategory.map(
      ({ categoryName, totalAmount }) => [categoryName, totalAmount],
    ),
  );
const getDeposits = async () =>
  (await get<Transaction[]>("/transactions")).filter(
    ({ type }) => type === "DEPOSIT",
  );

const pay = async (
  id: string,
  index: number,
  { date = "2026-06-15", deposit = false } = {},
) => {
  const { people } = await read(id);
  const url = `/receivables/${id}/people/${people[index]!.id}/payment`;
  return send("POST", url, { date, deposit });
};
const unpay = async (id: string, index: number) => {
  const { people } = await read(id);
  const url = `/receivables/${id}/people/${people[index]!.id}/payment`;
  return send("DELETE", url);
};
const deposit = (id: string, mode: "SINGLE" | "PER_PERSON") =>
  send("POST", `/receivables/${id}/deposits`, { mode });
const undo = async (id: string, index: number) => {
  const { people } = await read(id);
  return send(
    "DELETE",
    `/receivables/${id}/deposits/${people[index]!.depositId}`,
  );
};

beforeEach(async () => {
  await resetDatabase();
  vi.useFakeTimers({ toFake: ["Date"] });
  setToday("2026-06-15");
});
afterEach(() => vi.useRealTimers());
afterAll(() => db.$disconnect());

describe("criação e divisão", () => {
  it("divide em partes iguais, com a minha absorvendo o arredondamento", async () => {
    const id = await create();
    expect(await read(id)).toMatchObject({
      status: "OPEN",
      total: 100,
      myShare: 33.3,
      othersTotal: 66.7,
      receivedTotal: 0,
      pendingTotal: 66.7,
      toDepositTotal: 0,
      people: [
        { name: "João", amount: 33.35, paidOn: null },
        { name: "Ana", amount: 33.35, paidOn: null },
      ],
    });
  });

  it("recusa a divisão igual com excesso acima de R$ 0,25", async () => {
    const people = Array.from({ length: 7 }, (_, i) => person(`P${i}`));
    const data = { ...form, totalAmount: 100.1, people };
    const response = await request("POST", "/receivables", data);
    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: string }>().error).toMatch(/modo manual/);
    expect(await get("/receivables")).toEqual([]);
  });

  it("na manual, a minha parte fecha o total exato", async () => {
    const id = await create({ totalAmount: 150, ...manual(40.1, 30.25) });
    expect(await read(id)).toMatchObject({ myShare: 79.65, total: 150 });
    const over = { ...form, totalAmount: 70, ...manual(40, 30.01) };
    expect(await send("POST", "/receivables", over)).toBe(409);
  });

  it("valida os dados", async () => {
    const invalid = [
      { totalAmount: null },
      { totalAmount: 0 },
      { name: " " },
      { split: "MANUAL" },
      { ...manual(0) },
      { people: [person(" ")] },
    ];
    for (const overrides of invalid) {
      const data = { ...form, ...overrides };
      expect(await send("POST", "/receivables", data)).toBe(400);
    }
    const alone = { ...form, people: [] };
    expect(await send("POST", "/receivables", alone)).toBe(409);
  });

  it("não expõe nem altera dados de outra pessoa", async () => {
    const id = await create();
    const url = `/receivables/${id}`;
    const personId = (await read(id)).people[0]!.id;
    const expense = await createExpense();
    const statuses = [
      await send("GET", url, undefined, "user_bob"),
      await send("PUT", url, form, "user_bob"),
      await send("DELETE", url, undefined, "user_bob"),
      await send(
        "POST",
        `${url}/people/${personId}/payment`,
        { date: "2026-06-15", deposit: true },
        "user_bob",
      ),
      await send("POST", `${url}/deposits`, { mode: "SINGLE" }, "user_bob"),
      await send(
        "POST",
        "/receivables",
        { ...form, expense: { type: "TRANSACTION", id: expense } },
        "user_bob",
      ),
    ];
    expect(statuses).toEqual([404, 404, 404, 404, 404, 404]);
    const list = await request("GET", "/receivables", undefined, "user_bob");
    expect(list.json()).toEqual([]);
    expect((await read(id)).status).toBe("OPEN");
  });
});

describe("sem a minha parte", () => {
  const others = { includesMe: false };

  it("na igual, todos pagam o mesmo, mesmo passando um pouco do total", async () => {
    const people = [person("João"), person("Ana"), person("Bia")];
    const expense = await createExpense();
    const id = await createLinked("TRANSACTION", expense, {
      ...others,
      people,
    });
    expect(await read(id)).toMatchObject({
      includesMe: false,
      total: 100,
      myShare: 0,
      othersTotal: 100.05,
      people: [{ amount: 33.35 }, { amount: 33.35 }, { amount: 33.35 }],
    });
    for (const index of [0, 1, 2]) await pay(id, index);
    await deposit(id, "SINGLE");
    expect(await getBalances()).toEqual([0.05, 0.05]);
    expect(await getCategories()).toEqual({});
  });

  it("na manual, aceita a folga do arredondamento, mas não uma falta maior", async () => {
    const post = (...amounts: number[]) =>
      send("POST", "/receivables", {
        ...form,
        ...others,
        ...manual(...amounts),
      });
    expect(await post(60, 40)).toBe(201);
    expect(await post(33.35, 33.35, 33.35)).toBe(201);
    expect(await post(33.33, 33.33, 33.33)).toBe(201);
    expect(await post(60, 30)).toBe(409);
    expect(await post(60, 50)).toBe(409);
  });

  it("a despesa some do gasto por categoria", async () => {
    const expense = await createExpense();
    const id = await createLinked("TRANSACTION", expense, others);
    expect(await getCategories()).toEqual({});
    expect(await getBalances()).toEqual([-100, 0]);
    await pay(id, 0, { deposit: true });
    await pay(id, 1, { deposit: true });
    expect(await getBalances()).toEqual([0, 0]);
  });

  it.each([
    ["igual", {}, [60, 60]],
    ["manual", manual(70, 30), [84, 36]],
  ])(
    "recalcular na %s continua cobrindo o total",
    async (_, split, amounts) => {
      const expense = await createExpense();
      const id = await createLinked("TRANSACTION", expense, {
        ...others,
        ...split,
      });
      const url = `/transactions/${expense}?receivableUpdate=`;
      const change = { ...snack, amount: 120 };
      expect(await send("PUT", `${url}RECALCULATE`, change)).toBe(204);
      const updated = await read(id);
      expect(updated.people.map(({ amount }) => amount)).toEqual(amounts);
      expect(updated.myShare).toBe(0);

      // Quem pagou não muda, e os outros dividem o que resta.
      await pay(id, 0);
      const again = { ...snack, amount: 130 };
      expect(await send("PUT", `${url}RECALCULATE`, again)).toBe(204);
      expect(await read(id)).toMatchObject({ myShare: 0, othersTotal: 130 });
      // Nem recalcular nem manter cabem em um total menor que o já pago.
      const tooLow = { ...snack, amount: 10 };
      for (const choice of ["RECALCULATE", "KEEP"]) {
        expect(await send("PUT", `${url}${choice}`, tooLow)).toBe(409);
      }
    },
  );

  it("o que sobrar de uma pessoa removida fica comigo", async () => {
    const id = await create(others);
    const [joao, ana] = (await read(id)).people;
    const url = `/receivables/${id}`;
    await send("DELETE", `${url}/people/${ana!.id}`);
    expect((await read(id)).myShare).toBe(50);
    await pay(id, 0);
    // Com alguém pago, dá para renomear mesmo com a sobra.
    const rename = { ...form, ...others, name: "Pizza", split: "MANUAL" };
    expect(await send("PUT", url, { ...rename, people: [] })).toBe(204);
    expect(await read(id)).toMatchObject({
      name: "Pizza",
      myShare: 50,
      people: [{ id: joao!.id, amount: 50 }],
    });
  });
});

describe("despesa vinculada", () => {
  it("o total vem dela, e ela só entra em uma conta", async () => {
    const expense = await createExpense({ amount: 90 });
    const id = await createLinked("TRANSACTION", expense);
    expect(await read(id)).toMatchObject({
      total: 90,
      myShare: 30,
      expense: { type: "TRANSACTION", id: expense, name: "Lanche" },
    });
    const again = { ...form, expense: { type: "TRANSACTION", id: expense } };
    expect(await send("POST", "/receivables", again)).toBe(409);

    // Excluir a conta libera a despesa.
    expect(await send("DELETE", `/receivables/${id}`)).toBe(204);
    expect(await send("POST", "/receivables", again)).toBe(201);
  });

  it("na compra parcelada, vale o valor cheio", async () => {
    const { id: purchaseId } = await createPurchase();
    const id = await createLinked("PURCHASE", purchaseId);
    expect(await read(id)).toMatchObject({
      total: 100,
      expense: { type: "PURCHASE", installments: 3 },
    });
  });

  it("lista só as despesas que ainda podem ser vinculadas", async () => {
    const linked = await createExpense();
    await createLinked("TRANSACTION", linked);
    const free = await createExpense({ name: "Cinema" });
    await createExpense({ type: "DEPOSIT", name: "Salário" });
    const { id: purchaseId, creditCardId } = await createPurchase();
    await createWith("/subscriptions", {
      name: "Streaming",
      amount: 40,
      day: 10,
      categoryId: getCategoryId("ENTERTAINMENT"),
      chargeToCreditCard: true,
      creditCardId,
      endDate: null,
    });
    const expenses = await get<ReceivableExpense[]>("/receivables/expenses");
    expect(expenses.map(({ name }) => name).sort()).toEqual([
      "Churrasco",
      "Cinema",
      "Streaming",
    ]);
    expect(expenses).toContainEqual(
      expect.objectContaining({ id: purchaseId, amount: 100 }),
    );
    expect(expenses).toContainEqual(expect.objectContaining({ id: free }));
  });

  it("não vincula um depósito nem uma parcela solta", async () => {
    const salary = await createExpense({ type: "DEPOSIT" });
    await createPurchase();
    const { id: installment } = await db.transaction.findFirstOrThrow({
      where: { installment: 1 },
    });
    for (const id of [salary, installment]) {
      const data = { ...form, expense: { type: "TRANSACTION", id } };
      expect(await send("POST", "/receivables", data)).toBe(404);
    }
  });

  it("não pode ser excluída nem virar outro tipo", async () => {
    const expense = await createExpense();
    await createLinked("TRANSACTION", expense);
    const url = `/transactions/${expense}`;
    expect(await send("DELETE", url)).toBe(409);
    const asDeposit = { ...snack, type: "DEPOSIT" };
    expect(await send("PUT", url, asDeposit)).toBe(409);

    const { id: purchaseId } = await createPurchase();
    await createLinked("PURCHASE", purchaseId);
    const purchaseUrl = `/purchases/${purchaseId}?scope=${PurchaseScope.ALL}`;
    expect(await send("DELETE", purchaseUrl)).toBe(409);
    expect(await db.transaction.count({ where: { purchaseId } })).toBe(3);
  });
});

describe("mudança no valor da despesa vinculada", () => {
  const setup = async (overrides: Partial<typeof form> = {}) => {
    const expense = await createExpense();
    const id = await createLinked("TRANSACTION", expense, overrides);
    const update = (amount: number, choice?: string, changes: object = {}) =>
      request(
        "PUT",
        `/transactions/${expense}${choice ? `?receivableUpdate=${choice}` : ""}`,
        { ...snack, amount, ...changes },
      );
    return { id, expense, update };
  };
  const getAmounts = async (id: string) => {
    const { people, myShare } = await read(id);
    return [...people.map(({ amount }) => amount), myShare];
  };

  it("sem escolha, não salva e mostra o efeito de cada opção", async () => {
    const { id, update } = await setup();
    const response = await update(120);
    expect(response.statusCode).toBe(409);
    const { receivableImpact } = response.json<{
      receivableImpact: ReceivableImpact;
    }>();
    expect(receivableImpact).toMatchObject({
      id,
      name: "Lanche",
      previousTotal: 100,
      total: 120,
      previousMyShare: 33.3,
      recalculate: {
        error: null,
        myShare: 40,
        people: [{ name: "João", previousAmount: 33.35, amount: 40 }, {}],
      },
      keep: { error: null, myShare: 53.3, people: [{ amount: 33.35 }, {}] },
    });
    expect((await read(id)).total).toBe(100);
  });

  it("recalcula ou deixa como está, conforme a escolha", async () => {
    const first = await setup();
    expect((await first.update(120, "RECALCULATE")).statusCode).toBe(204);
    expect(await getAmounts(first.id)).toEqual([40, 40, 40]);

    const second = await setup();
    expect((await second.update(120, "KEEP")).statusCode).toBe(204);
    expect(await getAmounts(second.id)).toEqual([33.35, 33.35, 53.3]);
  });

  it("não pergunta quando o valor não muda", async () => {
    const { update } = await setup();
    const response = await update(100, undefined, { name: "Jantar" });
    expect(response.statusCode).toBe(204);
  });

  it("na manual, recalcula na proporção de cada um", async () => {
    const { id, update } = await setup(manual(40, 30));
    await update(120, "RECALCULATE");
    expect(await getAmounts(id)).toEqual([48, 36, 36]);
  });

  it("nunca muda quem já pagou", async () => {
    const { id, update } = await setup();
    await pay(id, 0);
    await update(120, "RECALCULATE");
    expect(await getAmounts(id)).toEqual([33.35, 40, 46.65]);
    await pay(id, 1);
    const response = await update(150);
    const { receivableImpact } = response.json<{
      receivableImpact: ReceivableImpact;
    }>();
    expect(receivableImpact.recalculate.error).toMatch(/Todos já pagaram/);
    expect(receivableImpact.keep.error).toBeNull();
    expect((await update(150, "RECALCULATE")).statusCode).toBe(409);
    expect((await update(150, "KEEP")).statusCode).toBe(204);
  });

  it("recusa a opção que deixaria os outros devendo mais que o total", async () => {
    const { id, update } = await setup();
    const { keep, recalculate } = (await update(60)).json<{
      receivableImpact: ReceivableImpact;
    }>().receivableImpact;
    expect(keep.error).toMatch(/passa do total/);
    expect(recalculate.error).toBeNull();
    expect((await update(60, "KEEP")).statusCode).toBe(409);
    expect((await read(id)).total).toBe(100);
    expect((await update(60, "RECALCULATE")).statusCode).toBe(204);
    expect(await getAmounts(id)).toEqual([20, 20, 20]);
  });

  it("vale para a compra no cartão, mesmo refeita em outras parcelas", async () => {
    const { id: purchaseId, data } = await createPurchase();
    const id = await createLinked("PURCHASE", purchaseId);
    const url = `/purchases/${purchaseId}`;
    const changes = { ...data, scope: PurchaseScope.ALL };

    // O mesmo total em mais parcelas não afeta a conta.
    const resplit = { ...changes, installments: 4 };
    expect(await send("PUT", url, resplit)).toBe(204);
    const raise = { ...resplit, amount: 120 };
    expect(await send("PUT", url, raise)).toBe(409);
    expect(await send("PUT", `${url}?receivableUpdate=KEEP`, raise)).toBe(204);
    expect(await getAmounts(id)).toEqual([33.35, 33.35, 53.3]);

    // Excluir parte das parcelas também muda o total.
    const next = `${url}?scope=${PurchaseScope.NEXT}`;
    expect(await send("DELETE", next)).toBe(409);
    expect(await send("DELETE", `${next}&receivableUpdate=RECALCULATE`)).toBe(
      204,
    );
    expect(await getAmounts(id)).toEqual([10, 10, 10]);
  });

  it("vale para a cobrança de uma assinatura", async () => {
    const subscription = {
      name: "Streaming",
      amount: 40,
      day: 10,
      categoryId: getCategoryId("ENTERTAINMENT"),
      chargeToCreditCard: false,
      creditCardId: null,
      endDate: null,
    };
    const subscriptionId = await createWith("/subscriptions", subscription);
    const { id: charge } = await db.transaction.findFirstOrThrow({
      where: { subscriptionId },
    });
    const id = await createLinked("TRANSACTION", charge, {
      people: [person("Ana")],
    });
    const url = `/subscriptions/${subscriptionId}`;
    const update = {
      ...subscription,
      amount: 60,
      scope: SubscriptionScope.CURRENT_AND_NEXT,
    };
    expect(await send("PUT", url, update)).toBe(409);
    expect(
      await send("PUT", url, { ...update, scope: SubscriptionScope.NEXT }),
    ).toBe(204);
    expect(
      await send("PUT", `${url}?receivableUpdate=RECALCULATE`, update),
    ).toBe(204);
    expect(await getAmounts(id)).toEqual([30, 30]);

    // Cancelar a partir deste mês excluiria a cobrança.
    const cancel = { scope: SubscriptionScope.CURRENT_AND_NEXT };
    expect(await send("POST", `${url}/cancel`, cancel)).toBe(409);
  });
});

describe("edição", () => {
  const update = (id: string, overrides: object) =>
    send("PUT", `/receivables/${id}`, { ...form, ...overrides });

  it("antes de alguém pagar, a igual é refeita com as pessoas atuais", async () => {
    const id = await create();
    const [joao] = (await read(id)).people;
    const people = [
      { id: joao!.id, name: "João Pedro", amount: null },
      person("Bia"),
      person("Caio"),
    ];
    expect(await update(id, { people })).toBe(204);
    expect(await read(id)).toMatchObject({
      myShare: 25,
      people: [
        { id: joao!.id, name: "João Pedro", amount: 25 },
        { name: "Bia", amount: 25 },
        { name: "Caio", amount: 25 },
      ],
    });
  });

  it("depois que alguém paga, só muda os pendentes e na manual", async () => {
    const id = await create();
    await pay(id, 0);
    const [joao, ana] = (await read(id)).people;
    const pending = { id: ana!.id, name: "Ana", amount: 33.35 };
    expect(await update(id, { people: [pending] })).toBe(409);
    const split = "MANUAL";
    const paid = { id: joao!.id, name: "João", amount: 1 };
    expect(await update(id, { split, people: [paid, pending] })).toBe(409);

    // Só o nome mudou, então a divisão continua sendo igual.
    expect(await update(id, { name: "Pizza", split, people: [pending] })).toBe(
      204,
    );
    expect(await read(id)).toMatchObject({ name: "Pizza", split: "EQUAL" });

    const changed = [{ ...pending, amount: 50 }];
    expect(await update(id, { split, people: changed })).toBe(204);
    expect(await read(id)).toMatchObject({
      split: "MANUAL",
      myShare: 16.65,
      people: [{ amount: 33.35, paidOn: "2026-06-15" }, { amount: 50 }],
    });
    const over = [{ ...pending, amount: 66.66 }];
    expect(await update(id, { split, people: over })).toBe(409);
  });

  it("remover um pendente devolve o valor para a minha parte", async () => {
    const id = await create();
    await pay(id, 0);
    const [joao, ana] = (await read(id)).people;
    const url = `/receivables/${id}/people`;
    expect(await send("DELETE", `${url}/${joao!.id}`)).toBe(409);
    expect(await send("DELETE", `${url}/${ana!.id}`)).toBe(204);
    expect(await read(id)).toMatchObject({
      myShare: 66.65,
      people: [{ name: "João", amount: 33.35 }],
    });
  });

  it("não remove a última pessoa", async () => {
    const id = await create({ people: [person("Ana")] });
    const [ana] = (await read(id)).people;
    const url = `/receivables/${id}/people/${ana!.id}`;
    expect(await send("DELETE", url)).toBe(409);
  });
});

describe("pagamento e lançamento", () => {
  it("marcar e deixar para depois não muda o saldo real nem o previsto", async () => {
    const id = await create();
    const before = await getBalances();
    expect(await pay(id, 0)).toBe(204);
    expect(await getBalances()).toEqual(before);
    expect(await read(id)).toMatchObject({
      status: "PARTIAL",
      receivedTotal: 33.35,
      pendingTotal: 33.35,
      toDepositTotal: 33.35,
    });
    expect(await getDeposits()).toEqual([]);

    expect(await pay(id, 0)).toBe(409);
    expect(await unpay(id, 0)).toBe(204);
    expect((await read(id)).status).toBe("OPEN");
  });

  it("não aceita data futura", async () => {
    const id = await create();
    expect(await pay(id, 0, { date: "2026-06-16" })).toBe(400);
  });

  it("lançar agora cria um reembolso só da pessoa, na data do pagamento", async () => {
    const id = await create();
    expect(await pay(id, 0, { date: "2026-06-12", deposit: true })).toBe(204);
    const deposits = await getDeposits();
    expect(deposits).toMatchObject([
      {
        name: "Reembolso de João: Lanche",
        amount: 33.35,
        categoryId: getCategoryId("REIMBURSEMENT"),
        receivableId: id,
      },
    ]);
    expect(deposits[0]!.date).toBe("2026-06-12T03:00:00.000Z");
    // O que entrou no real saiu do que faltava receber.
    expect(await getBalances()).toEqual([33.35, 66.7]);
    expect(await unpay(id, 0)).toBe(409);
  });

  it("o depósito único usa a data mais recente e soma o mesmo que os individuais", async () => {
    const single = await create();
    const each = await create();
    for (const id of [single, each]) {
      await pay(id, 0, { date: "2026-06-14" });
      await pay(id, 1, { date: "2026-06-11" });
    }
    expect(await deposit(single, "SINGLE")).toBe(204);
    expect(await getDeposits()).toMatchObject([
      { name: "Reembolso: Lanche", amount: 66.7 },
    ]);
    expect((await getDeposits())[0]!.date).toBe("2026-06-14T03:00:00.000Z");

    expect(await deposit(each, "PER_PERSON")).toBe(204);
    const amounts = (await getDeposits())
      .filter(({ receivableId }) => receivableId === each)
      .map(({ amount }) => amount);
    expect(amounts).toEqual([33.35, 33.35]);
    expect((await read(single)).status).toBe("SETTLED");
    expect((await read(each)).status).toBe("SETTLED");
  });

  it("lança só o que ainda não foi lançado", async () => {
    const id = await create();
    expect(await deposit(id, "SINGLE")).toBe(409);
    await pay(id, 0, { deposit: true });
    expect(await deposit(id, "SINGLE")).toBe(409);
    await pay(id, 1);
    expect(await deposit(id, "SINGLE")).toBe(204);
    expect((await getDeposits()).map(({ amount }) => amount)).toEqual([
      33.35, 33.35,
    ]);
    expect(await getBalances()).toEqual([66.7, 66.7]);
  });

  it("nunca lança o mesmo valor duas vezes, nem ao mesmo tempo", async () => {
    const id = await create();
    await pay(id, 0);
    await pay(id, 1);
    const statuses = await Promise.all([
      deposit(id, "SINGLE"),
      deposit(id, "PER_PERSON"),
      deposit(id, "SINGLE"),
    ]);
    expect(statuses.sort()).toEqual([204, 409, 409]);
    expect((await getDashboard()).realBalance).toBe(66.7);

    const other = await create();
    const payments = await Promise.all(
      Array.from({ length: 4 }, () => pay(other, 0, { deposit: true })),
    );
    expect(payments.sort()).toEqual([204, 409, 409, 409]);
    expect((await getDashboard()).realBalance).toBe(100.05);
  });

  it("desfazer o depósito volta o saldo e deixa todos dele como pagos", async () => {
    const id = await create();
    const before = await getBalances();
    await pay(id, 0);
    await pay(id, 1);
    expect((await read(id)).status).toBe("RECEIVED");
    await deposit(id, "SINGLE");
    expect(await undo(id, 0)).toBe(204);
    expect(await getBalances()).toEqual(before);
    expect(await getDeposits()).toEqual([]);
    expect(await read(id)).toMatchObject({
      status: "RECEIVED",
      toDepositTotal: 66.7,
      people: [
        { paidOn: "2026-06-15", depositId: null },
        { paidOn: "2026-06-15", depositId: null },
      ],
    });
  });

  it("o depósito só muda pela conta", async () => {
    const id = await create();
    await pay(id, 0, { deposit: true });
    const [reimbursement] = await getDeposits();
    const url = `/transactions/${reimbursement!.id}`;
    expect(await send("DELETE", url)).toBe(409);
    expect(await send("PUT", url, snack)).toBe(409);
    // Nem dá para excluir a conta com valores lançados.
    expect(await send("DELETE", `/receivables/${id}`)).toBe(409);
    await undo(id, 0);
    expect(await send("DELETE", `/receivables/${id}`)).toBe(204);

    // Um depósito de outra conta não pode ser desfeito por esta.
    const [first, second] = [await create(), await create()];
    await pay(first, 0, { deposit: true });
    const { depositId } = (await read(first)).people[0]!;
    const wrong = `/receivables/${second}/deposits/${depositId}`;
    expect(await send("DELETE", wrong)).toBe(404);
  });
});

describe("saldos e categorias", () => {
  it("criar a conta só muda o previsto, em qualquer mês", async () => {
    const expense = await createExpense();
    expect(await getBalances()).toEqual([-100, -100]);
    await createLinked("TRANSACTION", expense);
    expect(await getBalances()).toEqual([-100, -33.3]);
    expect(await getBalances("09")).toEqual([-100, -33.3]);
    expect((await getDashboard()).receivablesTotal).toBe(66.7);
  });

  it("a categoria mostra só a minha parte, e a despesa segue cheia", async () => {
    const expense = await createExpense();
    await createExpense({
      categoryId: getCategoryId("TRANSPORTATION"),
      amount: 66.6,
    });
    await createLinked("TRANSACTION", expense);
    const dashboard = await getDashboard();
    expect(dashboard.totalExpensePerCategory).toEqual([
      {
        ...withCategory("TRANSPORTATION"),
        totalAmount: 66.6,
        percentageOfTotal: 67,
      },
      { ...withCategory("FOOD"), totalAmount: 33.3, percentageOfTotal: 33 },
    ]);
    expect(dashboard.expensesTotal).toBe(166.6);
    expect(dashboard.entries.map(({ amount }) => amount)).toContain(100);
  });

  it("uma conta sem vínculo não muda as categorias", async () => {
    await createExpense();
    await create();
    expect(await getCategories()).toEqual({ Alimentação: 100 });
  });

  it("na compra parcelada, a minha parte se reparte e a fatura segue cheia", async () => {
    const { id: purchaseId, creditCardId } = await createPurchase();
    await createLinked("PURCHASE", purchaseId);
    const months = ["07", "08", "09"];
    const shares = [];
    const invoices = [];
    for (const month of months) {
      shares.push((await getCategories(month)).Alimentação);
      const url = `/credit-cards/${creditCardId}/invoices/2026-${month}`;
      invoices.push((await get<{ total: number }>(url)).total);
    }
    expect(shares).toEqual([11.1, 11.1, 11.1]);
    expect(invoices).toEqual([33.34, 33.33, 33.33]);
  });

  it("excluir a conta volta tudo ao valor cheio", async () => {
    const expense = await createExpense();
    const id = await createLinked("TRANSACTION", expense);
    await send("DELETE", `/receivables/${id}`);
    expect(await getCategories()).toEqual({ Alimentação: 100 });
    expect(await getBalances()).toEqual([-100, -100]);
  });
});
