import {
  addMonths,
  type Dashboard,
  getPlanEndDate,
  getPlanProgress,
  getPlanStartMonths,
  getToday,
  type PiggyBankDetails,
  sumMoney,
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
const [startMonth] = getPlanStartMonths();
const PLATEAU = [250, 250, 350, 350, 400, 400, 500, 500, 500, 500, 500, 500];

const expectStatus = async (
  status: number,
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  payload?: object,
  userId = "user_alice",
) => {
  const response = await app.inject({
    method,
    url,
    payload,
    headers: asUser(userId),
  });
  expect(response.statusCode, response.body).toBe(status);
  return response;
};
const getDetails = async (id: string) =>
  (
    await expectStatus(200, "GET", `/piggy-banks/${id}`)
  ).json<PiggyBankDetails>();

/** Situação do plano, conferindo sempre se a conta da meta fecha. */
const getProgress = async (id: string) => {
  const { plans, depositedTotal, targetAmount } = await getDetails(id);
  const plan = plans.find(({ status }) => status === "ACTIVE")!;
  const progress = getPlanProgress({ ...plan, tracking: plan.tracking! });
  const pending = progress.months.filter(({ status }) => status === "PENDING");
  if (depositedTotal < targetAmount!) {
    expect(
      sumMoney([
        depositedTotal,
        ...pending.map(({ planned }) => planned),
        progress.openAmount,
        -progress.extras.available,
      ]),
    ).toBe(targetAmount);
  } else {
    expect(pending).toEqual([]);
  }
  return progress;
};
const getPlanned = async (id: string) =>
  (await getProgress(id)).months.map(({ planned }) => planned);

/** Cofrinho com o plano de patamar da task, já escolhido. */
const createPlan = async ({ name = "Viagem", deposited = 0 } = {}) => {
  const { id } = (
    await expectStatus(201, "POST", "/piggy-banks", {
      name,
      targetAmount: 5000 + deposited,
      endDate: null,
    })
  ).json<{ id: string }>();
  if (deposited > 0) await deposit(id, deposited);
  await expectStatus(204, "POST", `/piggy-banks/${id}/plans`, {
    startMonth,
    endDate: getPlanEndDate(startMonth, 12),
    monthlyCeiling: null,
  });
  const { plans } = await getDetails(id);
  const plan = plans.find(({ model }) => model === "PLATEAU")!;
  await db.piggyBankPlan.update({
    where: { id: plan.id },
    data: { amounts: PLATEAU.map((amount) => BigInt(amount * 100)) },
  });
  await expectStatus(204, "POST", `/piggy-banks/${id}/plans/${plan.id}/choice`);
  return id;
};
const deposit = async (id: string, amount: number) =>
  (
    await expectStatus(201, "POST", `/piggy-banks/${id}/deposits`, {
      amount,
      date: getToday(),
    })
  ).json<{ id: string }>().id;
const confirm = (
  id: string,
  index: number,
  amount: number,
  { distributes = null as boolean | null, status = 204 } = {},
) =>
  expectStatus(status, "POST", `/piggy-banks/${id}/plan/months`, {
    month: addMonths(startMonth, index),
    amount,
    date: getToday(),
    distributes,
  });
const getInvestment = (overrides: object = {}) => ({
  name: "Tesouro",
  amount: 80,
  type: "INVESTMENT",
  categoryId: getCategoryId("OTHER"),
  paymentMethod: "PIX",
  date: new Date().toISOString(),
  isSettled: false,
  piggyBankId: null,
  ...overrides,
});
const invest = async (overrides: object = {}) =>
  (
    await expectStatus(201, "POST", "/transactions", getInvestment(overrides))
  ).json<Transaction>().id;
/** Transação que confirmou um mês. */
const getMonthDeposit = async (index: number) =>
  (
    await db.piggyBankPlanEntry.findFirstOrThrow({
      where: { month: addMonths(startMonth, index) },
    })
  ).transactionId!;

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("confirmar um mês", () => {
  it("lança o investimento, e os pendentes não entram em nenhum saldo", async () => {
    const id = await createPlan({ deposited: 100 });
    const [year, month] = startMonth.split("-");
    const getDashboard = async () =>
      (
        await expectStatus(200, "GET", `/dashboard?year=${year}&month=${month}`)
      ).json<Dashboard>();
    const before = await getDashboard();
    expect([before.realBalance, before.expectedBalance]).toEqual([-100, -100]);

    await confirm(id, 0, 250);
    const { transactions, depositedTotal } = await getDetails(id);
    expect(transactions).toHaveLength(2);
    expect(transactions).toContainEqual(
      expect.objectContaining({
        name: "Depósito no cofrinho: Viagem",
        type: "INVESTMENT",
        amount: 250,
        piggyBankId: id,
      }),
    );
    expect(depositedTotal).toBe(350);
    expect((await getDashboard()).realBalance).toBe(-350);
    expect(await getProgress(id)).toMatchObject({
      nextMonth: { month: addMonths(startMonth, 1), planned: 250 },
      missing: 4750,
    });
  });

  it("segue a ordem dos meses", async () => {
    const id = await createPlan();
    await confirm(id, 1, 250, { status: 409 });
    await confirm(id, 0, 250);
    const again = await confirm(id, 0, 250, { status: 409 });
    expect(again.json().error).toMatch(/próximo mês a confirmar é/);
  });

  it("duas confirmações ao mesmo tempo valem uma só", async () => {
    const id = await createPlan();
    const url = `/piggy-banks/${id}/plan/months`;
    const responses = await Promise.all(
      [1, 2, 3].map(() =>
        app.inject({
          method: "POST",
          url,
          headers: asUser("user_alice"),
          payload: {
            month: startMonth,
            amount: 250,
            date: getToday(),
            distributes: null,
          },
        }),
      ),
    );
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([
      204, 409, 409,
    ]);
    expect((await getDetails(id)).depositedTotal).toBe(250);
  });

  it.each([
    [0, [360, 410, 410, ...Array(6).fill(510)]],
    [50, [354.44, 404.44, 404.44, ...Array(5).fill(504.44), 504.48]],
  ])("com R$ %d de extras, distribui a falta", async (extras, planned) => {
    const id = await createPlan();
    await confirm(id, 0, 250);
    await confirm(id, 1, 250);
    if (extras > 0) await deposit(id, extras);
    const unanswered = await confirm(id, 2, 260, { status: 409 });
    expect(unanswered.json().error).toMatch(/Escolha o que fazer/);
    await confirm(id, 2, 260, { distributes: true });
    expect((await getPlanned(id)).slice(3)).toEqual(planned);
  });

  it("não pergunta quando os extras cobrem a falta", async () => {
    const id = await createPlan();
    await confirm(id, 0, 250);
    await confirm(id, 1, 350);
    await confirm(id, 2, 260);
    const { extras, openAmount } = await getProgress(id);
    expect(extras).toEqual({ total: 100, used: 90, available: 10 });
    expect(openAmount).toBe(0);
    expect((await getPlanned(id)).slice(3)).toEqual(PLATEAU.slice(3));
  });

  it("com zero não cria lançamento, e dá para desfazer", async () => {
    const id = await createPlan();
    await confirm(id, 0, 0, { distributes: false });
    await confirm(id, 1, 250);
    expect((await getDetails(id)).transactions).toHaveLength(1);
    const { months, openAmount } = await getProgress(id);
    expect(openAmount).toBe(250);
    const getUrl = (index: number) =>
      `/piggy-banks/${id}/plan/months/${months[index]!.entryId}`;
    await expectStatus(404, "DELETE", getUrl(0), undefined, "user_bob");
    // O segundo mês tem um depósito, que se desfaz pelo histórico.
    await expectStatus(409, "DELETE", getUrl(1));
    await expectStatus(204, "DELETE", getUrl(0));
    expect(await getProgress(id)).toMatchObject({
      openAmount: 0,
      nextMonth: { month: startMonth },
    });
  });

  it("alcançar a meta dispensa os outros meses", async () => {
    const id = await createPlan();
    await confirm(id, 0, 5000);
    const { months, missing } = await getProgress(id);
    expect(missing).toBe(0);
    expect(months[11]?.status).toBe("DISMISSED");
    await confirm(id, 1, 250, { status: 409 });
    await expectStatus(
      204,
      "DELETE",
      `/transactions/${await getMonthDeposit(0)}`,
    );
    expect((await getProgress(id)).nextMonth?.month).toBe(startMonth);
  });

  it("recusa valor negativo, data futura, sem plano, arquivado e de outra pessoa", async () => {
    const id = await createPlan();
    await confirm(id, 0, -1, { status: 400 });
    const url = `/piggy-banks/${id}/plan/months`;
    const payload = {
      month: startMonth,
      amount: 250,
      date: getToday(),
      distributes: null,
    };
    const future = { ...payload, date: "2099-01-01" };
    await expectStatus(400, "POST", url, future);
    await expectStatus(404, "POST", url, payload, "user_bob");
    await expectStatus(204, "POST", `/piggy-banks/${id}/archive`);
    await confirm(id, 0, 250, { status: 409 });
    await expectStatus(204, "POST", `/piggy-banks/${id}/unarchive`);
    await expectStatus(204, "DELETE", `/piggy-banks/${id}/plan`);
    await confirm(id, 0, 250, { status: 409 });
    expect((await getDetails(id)).depositedTotal).toBe(0);
  });
});

describe("extras", () => {
  it("contam o depósito avulso, o da home e o investimento movido", async () => {
    const id = await createPlan({ deposited: 1000 });
    expect((await getProgress(id)).extras.total).toBe(0);
    await deposit(id, 100);
    await invest({ piggyBankId: id });
    const loose = await invest({ amount: 20 });
    const moveUrl = `/transactions/${loose}/piggy-bank`;
    await expectStatus(204, "PUT", moveUrl, { piggyBankId: id });
    const { extras } = await getProgress(id);
    expect(extras).toEqual({ total: 200, used: 0, available: 200 });
    // Os próximos meses não mudam.
    expect(await getPlanned(id)).toEqual(PLATEAU);

    await expectStatus(204, "PUT", moveUrl, { piggyBankId: null });
    expect((await getProgress(id)).extras.total).toBe(180);
  });

  it("um saque não muda o plano", async () => {
    const id = await createPlan();
    await confirm(id, 0, 250);
    const before = await getProgress(id);
    await expectStatus(201, "POST", `/piggy-banks/${id}/withdrawals`, {
      amount: 200,
      date: getToday(),
    });
    expect(await getProgress(id)).toEqual(before);
  });

  it("vão para o plano do outro cofrinho quando o investimento muda de lugar", async () => {
    const from = await createPlan();
    const to = await createPlan({ name: "Carro" });
    await confirm(from, 0, 250);
    const transaction = await getMonthDeposit(0);
    await expectStatus(204, "PUT", `/transactions/${transaction}/piggy-bank`, {
      piggyBankId: to,
    });
    expect((await getProgress(from)).nextMonth?.month).toBe(startMonth);
    expect(await getProgress(to)).toMatchObject({
      extras: { total: 250 },
      nextMonth: { month: startMonth },
    });
  });
});

describe("mudanças nos depósitos", () => {
  it("editar o valor refaz a distribuição, e excluir devolve o mês", async () => {
    const id = await createPlan();
    await confirm(id, 0, 140, { distributes: true });
    await confirm(id, 1, 260);
    expect((await getPlanned(id))[2]).toBe(360);
    const transaction = await getMonthDeposit(0);
    const edit = (amount: number) =>
      expectStatus(
        204,
        "PUT",
        `/transactions/${transaction}`,
        getInvestment({ amount, piggyBankId: id }),
      );
    await edit(30);
    expect((await getPlanned(id))[2]).toBe(370);
    // O segundo mês foi confirmado sem falta, então a nova fica em aberto.
    expect((await getProgress(id)).openAmount).toBe(10);
    await edit(300);
    expect(await getProgress(id)).toMatchObject({
      openAmount: 0,
      extras: { total: 60 },
    });

    await expectStatus(204, "DELETE", `/transactions/${transaction}`);
    expect(await getProgress(id)).toMatchObject({
      nextMonth: { month: startMonth, planned: 250 },
      extras: { total: 10 },
    });
    await confirm(id, 0, 250);
    expect((await getProgress(id)).nextMonth?.month).toBe(
      addMonths(startMonth, 2),
    );
  });

  it("mudar um depósito de antes do plano também mantém a conta fechada", async () => {
    const id = await createPlan({ deposited: 1000 });
    const { transactions } = await getDetails(id);
    await expectStatus(204, "DELETE", `/transactions/${transactions[0]!.id}`);
    expect(await getProgress(id)).toMatchObject({
      openAmount: 1000,
      missing: 6000,
    });
    await deposit(id, 300);
    expect((await getProgress(id)).openAmount).toBe(700);
  });

  it("excluir o plano mantém os depósitos, e o próximo começa do zero", async () => {
    const id = await createPlan();
    await confirm(id, 0, 250);
    await deposit(id, 50);
    await expectStatus(204, "DELETE", `/piggy-banks/${id}/plan`);
    expect(await db.piggyBankPlanEntry.count()).toBe(0);
    expect((await getDetails(id)).depositedTotal).toBe(300);
    await expectStatus(204, "POST", `/piggy-banks/${id}/plans`, {
      startMonth,
      endDate: getPlanEndDate(startMonth, 1),
      monthlyCeiling: null,
    });
    const { plans } = await getDetails(id);
    const [plan] = plans.filter(({ status }) => status === "OPTION");
    const url = `/piggy-banks/${id}/plans/${plan!.id}/choice`;
    await expectStatus(204, "POST", url);
    expect(await getProgress(id)).toMatchObject({
      extras: { total: 0 },
      missing: 4700,
    });
  });
});
