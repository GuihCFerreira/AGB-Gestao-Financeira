import {
  getPlanEndDate,
  getPlanStartMonths,
  getToday,
  type PiggyBankDetails,
  sumMoney,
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
import { asUser, createTestApp, db, resetDatabase } from "./helpers";

const app = createTestApp();
const aiApp = createTestApp({ OPENROUTER_API_KEY: "sk-teste" });
const [startMonth, nextMonth] = getPlanStartMonths();

type Method = "GET" | "POST" | "PUT" | "DELETE";
const request = (
  method: Method,
  url: string,
  payload?: object,
  { userId = "user_alice", target = app } = {},
) => target.inject({ method, url, payload, headers: asUser(userId) });
const expectStatus = async (
  status: number,
  ...args: Parameters<typeof request>
) => {
  const response = await request(...args);
  expect(response.statusCode, response.body).toBe(status);
  return response;
};
const expectConflict = async (
  message: RegExp,
  ...args: Parameters<typeof request>
) => {
  const response = await expectStatus(409, ...args);
  expect(response.json().error).toMatch(message);
};

const createPiggyBank = async (overrides: object = {}) => {
  const response = await expectStatus(201, "POST", "/piggy-banks", {
    name: "Viagem secreta",
    targetAmount: 5000,
    endDate: null,
    ...overrides,
  });
  return response.json<{ id: string }>().id;
};
const deposit = (id: string, amount: number) =>
  expectStatus(201, "POST", `/piggy-banks/${id}/deposits`, {
    amount,
    date: getToday(),
  });
const getDetails = async (id: string, target = app) =>
  (
    await expectStatus(200, "GET", `/piggy-banks/${id}`, undefined, { target })
  ).json<PiggyBankDetails>();

const getForm = (months = 12, overrides: object = {}) => ({
  startMonth,
  endDate: getPlanEndDate(startMonth, months),
  monthlyCeiling: null,
  ...overrides,
});
const generate = (id: string, form: object = getForm(), target = app) =>
  expectStatus(204, "POST", `/piggy-banks/${id}/plans`, form, { target });
const choose = async (id: string, model = "EQUAL") => {
  const { plans } = await getDetails(id);
  const plan = plans.find(
    (item) => item.model === model && item.status === "OPTION",
  )!;
  await expectStatus(204, "POST", `/piggy-banks/${id}/plans/${plan.id}/choice`);
  return plan;
};
const getStatuses = async (id: string) =>
  (await getDetails(id)).plans.map(({ status }) => status);

beforeEach(resetDatabase);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
afterAll(() => db.$disconnect());

describe("gerar", () => {
  it("cria os três modelos, sempre com a soma exata do que falta", async () => {
    const id = await createPiggyBank({ targetAmount: 5000.07 });
    await deposit(id, 1200);
    await generate(id);
    const { plans, endDate, planQuota } = await getDetails(id);
    expect(plans.map(({ model }) => model)).toEqual([
      "EQUAL",
      "GRADUAL",
      "PLATEAU",
    ]);
    for (const plan of plans) {
      expect(plan).toMatchObject({ status: "OPTION", texts: null, startMonth });
      expect(plan.amounts).toHaveLength(12);
      expect(sumMoney(plan.amounts)).toBe(3800.07);
    }
    // A data final do cofrinho só muda na escolha.
    expect(endDate).toBeNull();
    expect(planQuota).toBeNull();
  });

  it("aceita a maior meta possível", async () => {
    const id = await createPiggyBank({ targetAmount: 99_999_999.99 });
    await generate(id, getForm(1));
    expect((await getDetails(id)).plans[0]?.amounts).toEqual([99_999_999.99]);
  });

  it("um saque não aumenta o que falta planejar", async () => {
    const id = await createPiggyBank();
    await deposit(id, 1000);
    await expectStatus(201, "POST", `/piggy-banks/${id}/withdrawals`, {
      amount: 400,
      date: getToday(),
    });
    await generate(id);
    const [plan] = (await getDetails(id)).plans;
    expect(sumMoney(plan!.amounts)).toBe(4000);
  });

  it("só traz os modelos que cabem no prazo e no teto", async () => {
    const id = await createPiggyBank({ targetAmount: 1200 });
    const getModels = async (form: object) => {
      await generate(id, form);
      return (await getDetails(id)).plans
        .filter(({ status }) => status === "OPTION")
        .map(({ model }) => model);
    };
    expect(await getModels(getForm(1))).toEqual(["EQUAL"]);
    expect(await getModels(getForm(3))).toEqual(["EQUAL", "GRADUAL"]);
    expect(await getModels(getForm(12, { monthlyCeiling: 100 }))).toEqual([
      "EQUAL",
    ]);
    expect(await getModels(getForm(12, { monthlyCeiling: 120 }))).toHaveLength(
      3,
    );
  });

  it("recusa sem meta, com a meta alcançada, arquivado e de outra pessoa", async () => {
    const noGoal = await createPiggyBank({ targetAmount: null });
    const url = `/piggy-banks/${noGoal}/plans`;
    await expectConflict(/valor de meta/, "POST", url, getForm());

    const id = await createPiggyBank({ name: "Outro", targetAmount: 100 });
    const plansUrl = `/piggy-banks/${id}/plans`;
    await expectStatus(404, "POST", plansUrl, getForm(), {
      userId: "user_bob",
    });
    await expectStatus(204, "POST", `/piggy-banks/${id}/archive`);
    await expectConflict(/arquivado/, "POST", plansUrl, getForm());
    await expectStatus(204, "POST", `/piggy-banks/${id}/unarchive`);
    await deposit(id, 100);
    await expectConflict(/já foi alcançada/, "POST", plansUrl, getForm());
  });

  it.each([
    [{ startMonth: "2020-01" }],
    [{ endDate: "2020-01-31" }],
    [{ startMonth: nextMonth, endDate: getPlanEndDate(startMonth, 1) }],
    [{ endDate: getPlanEndDate(startMonth, 121) }],
    [{ monthlyCeiling: 0 }],
  ])("recusa os dados %j", async (overrides) => {
    const id = await createPiggyBank();
    await expectStatus(
      400,
      "POST",
      `/piggy-banks/${id}/plans`,
      getForm(12, overrides),
    );
  });
});

describe("escolher e excluir", () => {
  it("deixa um só ativo, muda a data final e guarda os outros", async () => {
    const id = await createPiggyBank({ endDate: "2099-01-01" });
    await generate(id);
    await generate(id);
    expect(await getStatuses(id)).toEqual([
      ...["OPTION", "OPTION", "OPTION"],
      ...["OTHER", "OTHER", "OTHER"],
    ]);
    const { id: planId } = await choose(id, "GRADUAL");
    const { plans, ...piggyBank } = await getDetails(id);
    expect(piggyBank).toMatchObject({
      hasActivePlan: true,
      endDate: getPlanEndDate(startMonth, 12),
    });
    expect(plans.filter(({ status }) => status === "ACTIVE")).toMatchObject([
      { id: planId },
    ]);
    expect(plans.filter(({ status }) => status === "OTHER")).toHaveLength(5);

    const plansUrl = `/piggy-banks/${id}/plans`;
    await expectConflict(/já tem um plano ativo/, "POST", plansUrl, getForm());
    const other = plans.find(({ status }) => status === "OTHER")!;
    const otherUrl = `${plansUrl}/${other.id}/choice`;
    await expectConflict(/já tem um plano ativo/, "POST", otherUrl);

    // Excluir o ativo não libera os que não foram escolhidos.
    await expectStatus(204, "DELETE", `/piggy-banks/${id}/plan`);
    expect(await getStatuses(id)).toEqual(Array(5).fill("OTHER"));
    await expectConflict(/só para consulta/, "POST", otherUrl);
    await expectConflict(
      /não tem um plano/,
      "DELETE",
      `/piggy-banks/${id}/plan`,
    );
  });

  it("duas escolhas ao mesmo tempo deixam só uma valer", async () => {
    const id = await createPiggyBank();
    await generate(id);
    const { plans } = await getDetails(id);
    const responses = await Promise.all(
      plans.map((plan) =>
        request("POST", `/piggy-banks/${id}/plans/${plan.id}/choice`),
      ),
    );
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([
      204, 409, 409,
    ]);
    expect((await getStatuses(id)).sort()).toEqual([
      "ACTIVE",
      "OTHER",
      "OTHER",
    ]);
  });

  it("com o plano ativo, trava a meta e a data, mas não o nome nem os depósitos", async () => {
    const id = await createPiggyBank();
    await generate(id);
    await choose(id);
    const { endDate } = await getDetails(id);
    const form = { name: "Viagem secreta", targetAmount: 5000, endDate };
    const url = `/piggy-banks/${id}`;
    for (const change of [
      { targetAmount: 6000 },
      { targetAmount: null },
      { endDate: null },
    ]) {
      await expectConflict(/Exclua o plano/, "PUT", url, {
        ...form,
        ...change,
      });
    }
    await expectStatus(204, "PUT", url, { ...form, name: "Praia" });
    await deposit(id, 500);

    // O novo plano já conta o que foi guardado.
    await expectStatus(204, "DELETE", `${url}/plan`);
    await expectStatus(204, "PUT", url, { ...form, targetAmount: 6000 });
    await generate(id);
    const [plan] = (await getDetails(id)).plans;
    expect(sumMoney(plan!.amounts)).toBe(5500);
  });

  it("não aceita planos de antes de uma mudança", async () => {
    const id = await createPiggyBank();
    await generate(id);
    const { plans } = await getDetails(id);
    const url = `/piggy-banks/${id}/plans/${plans[0]!.id}/choice`;
    await deposit(id, 100);
    await expectConflict(/Gere os planos de novo/, "POST", url);
    await expectStatus(404, "POST", url, undefined, { userId: "user_bob" });

    await generate(id);
    expect((await getStatuses(id)).slice(0, 3)).toEqual(
      Array(3).fill("OPTION"),
    );
    await expectStatus(204, "PUT", `/piggy-banks/${id}`, {
      name: "Viagem secreta",
      targetAmount: 7000,
      endDate: null,
    });
    expect(await getStatuses(id)).toEqual(Array(6).fill("OTHER"));

    await generate(id);
    await db.piggyBankPlan.updateMany({ data: { startMonth: "2020-01" } });
    const [plan] = (await getDetails(id)).plans;
    await expectConflict(
      /mês de início/,
      "POST",
      `/piggy-banks/${id}/plans/${plan!.id}/choice`,
    );
  });

  it("arquivado fica só para consulta, e excluir o cofrinho leva os planos", async () => {
    const id = await createPiggyBank();
    await generate(id);
    await choose(id);
    await expectStatus(204, "POST", `/piggy-banks/${id}/archive`);
    await expectConflict(/arquivado/, "DELETE", `/piggy-banks/${id}/plan`);
    expect(await getStatuses(id)).toContain("ACTIVE");
    await expectStatus(204, "DELETE", `/piggy-banks/${id}`);
    expect(await db.piggyBankPlan.count()).toBe(0);
  });
});

describe("com a IA", () => {
  interface Answer {
    modelo: string;
    valoresEmCentavos: number[];
  }
  const EQUAL = { modelo: "igual", valoresEmCentavos: Array(4).fill(125_000) };
  const GRADUAL = {
    modelo: "crescente_gradual",
    valoresEmCentavos: [50_000, 100_000, 150_000, 200_000],
  };
  const PLATEAU = {
    modelo: "crescente_patamar",
    valoresEmCentavos: [50_000, 100_000, 175_000, 175_000],
  };
  const WRONG_GRADUAL = {
    modelo: "crescente_gradual",
    valoresEmCentavos: [50_000, 100_000, 150_000, 210_000],
  };
  const toContent = (answers: Answer[]) =>
    JSON.stringify({
      planos: answers.map((answer) => ({
        ...answer,
        resumo: `Resumo ${answer.modelo}`,
        pontoPositivo: "Previsível",
        pontoDeAtencao: "Exige disciplina",
      })),
    });
  /** Simula o OpenRouter. Um número é o status de uma falha. */
  const mockAi = (...answers: (Answer[] | string | number)[]) => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      const answer = answers[requests.length] ?? 500;
      requests.push(init.body);
      if (typeof answer === "number") {
        return Response.json({}, { status: answer });
      }
      const content = typeof answer === "string" ? answer : toContent(answer);
      return Response.json({ choices: [{ message: { content } }] });
    });
    return requests;
  };
  const FORM = getForm(4);
  /** Modelo, primeiro mês e se veio da IA. */
  const getOptions = async (id: string) =>
    (await getDetails(id, aiApp)).plans
      .filter(({ status }) => status === "OPTION")
      .map(({ model, amounts, texts }) => [model, amounts[0], texts !== null]);
  const getQuota = async (id: string) =>
    (await getDetails(id, aiApp)).planQuota;

  it("usa os planos certos, com os textos, e só envia o necessário", async () => {
    const id = await createPiggyBank();
    const requests = mockAi([PLATEAU, GRADUAL, EQUAL]);
    await generate(id, { ...FORM, monthlyCeiling: 2000 }, aiApp);
    expect(requests).toHaveLength(1);
    expect(await getOptions(id)).toEqual([
      ["EQUAL", 1250, true],
      ["GRADUAL", 500, true],
      ["PLATEAU", 500, true],
    ]);
    const [plan] = (await getDetails(id, aiApp)).plans;
    expect(plan?.texts).toEqual({
      summary: "Resumo igual",
      strength: "Previsível",
      caution: "Exige disciplina",
    });
    const [body] = requests;
    expect(body).toContain("R$ 5000,00 (500000 centavos)");
    expect(body).toContain("Teto mensal: R$ 2000,00 (200000 centavos)");
    expect(body).not.toContain("Viagem");
    expect(JSON.parse(body!)).toMatchObject({
      model: "anthropic/claude-haiku-5.5",
      reasoning: { effort: "low" },
      response_format: { type: "json_schema", json_schema: { strict: true } },
      provider: { require_parameters: true },
    });
  });

  it("pede uma correção só do que veio errado, dizendo o erro", async () => {
    const id = await createPiggyBank();
    const requests = mockAi([EQUAL, WRONG_GRADUAL], [GRADUAL, PLATEAU]);
    await generate(id, FORM, aiApp);
    expect(requests).toHaveLength(2);
    const { messages } = JSON.parse(requests[1]!);
    const correction = messages.at(-1).content;
    expect(correction).toMatch(/"crescente_gradual": a soma deve ser 500000/);
    expect(correction).toMatch(/"crescente_patamar": faltou/);
    expect(correction).not.toContain('"igual"');
    expect((await getOptions(id)).map(([, , usedAi]) => usedAi)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("se errar de novo, calcula o modelo por código, sem os textos", async () => {
    const id = await createPiggyBank();
    mockAi([EQUAL, WRONG_GRADUAL, PLATEAU], [WRONG_GRADUAL]);
    await generate(id, FORM, aiApp);
    const options = await getOptions(id);
    expect(options.map(([, , usedAi]) => usedAi)).toEqual([true, false, true]);
    for (const { amounts } of (await getDetails(id, aiApp)).plans) {
      expect(sumMoney(amounts)).toBe(5000);
    }
    expect((await getQuota(id))?.remaining).toBe(2);
  });

  it.each<[string, Parameters<typeof mockAi>]>([
    ["fora do ar", [500]],
    ["com a chave recusada", [401]],
    ["com o pedido recusado", [400]],
    ["com resposta que não é JSON", ["Claro! Aqui estão"]],
    ["com resposta cortada", [toContent([EQUAL, GRADUAL]).slice(0, -20)]],
    ["com o formato errado", ['{"planos":[{"modelo":"igual"}]}']],
    ["com resposta vazia", [""]],
    ["só com planos errados", [[WRONG_GRADUAL], [WRONG_GRADUAL]]],
  ])("%s, calcula tudo por código e devolve o uso", async (_name, answers) => {
    const id = await createPiggyBank();
    const requests = mockAi(...answers);
    await generate(id, FORM, aiApp);
    const options = await getOptions(id);
    expect(options).toHaveLength(3);
    expect(options.every(([, , usedAi]) => !usedAi)).toBe(true);
    // Só um plano errado merece a correção.
    expect(requests).toHaveLength(answers.length);
    expect(await getQuota(id)).toEqual({ remaining: 3, renewsAt: null });
  });

  it("pede a correção de um modelo repetido", async () => {
    const id = await createPiggyBank();
    const requests = mockAi([EQUAL, EQUAL, GRADUAL, PLATEAU], [EQUAL]);
    await generate(id, FORM, aiApp);
    expect(requests).toHaveLength(2);
    const correction = JSON.parse(requests[1]!).messages.at(-1).content;
    expect(correction).toMatch(/"igual": este plano veio repetido/);
    expect(correction).not.toContain("crescente");
    expect((await getOptions(id)).every(([, , usedAi]) => usedAi)).toBe(true);
  });

  it("envia um schema sem as regras que o Haiku recusa, também na correção", async () => {
    const id = await createPiggyBank();
    const requests = mockAi([EQUAL], [GRADUAL, PLATEAU]);
    await generate(id, FORM, aiApp);
    const [first, correction] = requests.map((body) => JSON.parse(body));
    expect(correction).toEqual({
      ...first,
      messages: expect.any(Array),
    });
    const { schema } = first.response_format.json_schema;
    expect(JSON.stringify(schema)).not.toMatch(
      /"(minimum|maximum|exclusiveMinimum|exclusiveMaximum|multipleOf|minItems|maxItems)"/,
    );
    for (const item of [schema, schema.properties.planos.items]) {
      expect(item.additionalProperties).toBe(false);
      expect(item.required).toEqual(Object.keys(item.properties));
    }
  });

  it("no tempo esgotado, calcula tudo por código", async () => {
    const id = await createPiggyBank();
    const getSignal = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort());
    const logError = vi.spyOn(aiApp.log, "error");
    await generate(id, FORM, aiApp);
    expect(getSignal.mock.calls).toEqual([[60_000]]);
    expect(logError.mock.calls[0]?.[1]).toBe("A IA não respondeu a tempo");
    expect((await getOptions(id)).map(([, , usedAi]) => usedAi)).toEqual([
      false,
      false,
      false,
    ]);
    expect((await getQuota(id))?.remaining).toBe(3);
  });

  it("a correção só usa o tempo que sobrou", async () => {
    const id = await createPiggyBank();
    const getSignal = vi.spyOn(AbortSignal, "timeout");
    vi.useFakeTimers({ toFake: ["Date"] });
    mockAi([EQUAL], [GRADUAL, PLATEAU]);
    const answer = fetch;
    vi.stubGlobal("fetch", (...args: Parameters<typeof fetch>) => {
      vi.setSystemTime(Date.now() + 50_000);
      return answer(...args);
    });
    await generate(id, FORM, aiApp);
    const [[first], [correction]] = getSignal.mock.calls as [
      [number],
      [number],
    ];
    expect(first).toBe(60_000);
    expect(correction).toBeLessThanOrEqual(40_000);
    expect(correction).toBeGreaterThan(30_000);
  });

  it.each<[string, Parameters<typeof mockAi>, [string, number?][]]>([
    ["da chamada", [402], [["A chamada à IA falhou", 402]]],
    ["do formato", ["{"], [["A IA não seguiu o formato JSON"]]],
    [
      "dos planos",
      [
        [EQUAL, WRONG_GRADUAL],
        [WRONG_GRADUAL, PLATEAU],
      ],
      [
        ["A IA errou os planos: crescente_gradual, crescente_patamar"],
        ["A IA errou os planos: crescente_gradual"],
      ],
    ],
  ])(
    "registra a falha %s sem a chave e sem os valores",
    async (_name, answers, expected) => {
      const id = await createPiggyBank();
      const logError = vi.spyOn(aiApp.log, "error");
      mockAi(...answers);
      await generate(id, FORM, aiApp);
      expect(logError.mock.calls).toEqual(
        expected.map(([message, status]) => [
          { model: "anthropic/claude-haiku-5.5", status },
          message,
        ]),
      );
    },
  );

  it("não chama a IA quando o teto não alcança a meta", async () => {
    const id = await createPiggyBank();
    const requests = mockAi([EQUAL]);
    const form = { ...FORM, monthlyCeiling: 1249.99 };
    await expectConflict(
      /a meta não é alcançada/,
      "POST",
      `/piggy-banks/${id}/plans`,
      form,
      { target: aiApp },
    );
    expect(requests).toHaveLength(0);
    expect((await getQuota(id))?.remaining).toBe(3);
  });

  it("libera três por semana, somando os cofrinhos, e depois calcula por código", async () => {
    const ids = [
      await createPiggyBank(),
      await createPiggyBank({ name: "Carro" }),
    ];
    const all = [EQUAL, GRADUAL, PLATEAU];
    const requests = mockAi(all, all, all, all);
    for (const index of [0, 1, 0]) await generate(ids[index]!, FORM, aiApp);
    const quota = await getQuota(ids[1]!);
    expect(quota?.remaining).toBe(0);
    // A semana conta a partir da primeira geração.
    const [first] = await db.aiPlanGeneration.findMany();
    expect(quota?.renewsAt).toBe(
      subHours(first!.cycleStartedAt, -7 * 24).toISOString(),
    );

    await generate(ids[1]!, FORM, aiApp);
    expect(requests).toHaveLength(3);
    expect((await getOptions(ids[1]!)).every(([, , usedAi]) => !usedAi)).toBe(
      true,
    );
    // Excluir o cofrinho não devolve a cota, e a dos relatórios é outra.
    await expectStatus(204, "DELETE", `/piggy-banks/${ids[0]}`);
    expect((await getQuota(ids[1]!))?.remaining).toBe(0);
    const report = await request("GET", "/ai-reports/quota");
    expect(report.json().remaining).toBe(3);

    await db.aiPlanGeneration.updateMany({
      data: { cycleStartedAt: subHours(new Date(), 7 * 24 + 1) },
    });
    await generate(ids[1]!, FORM, aiApp);
    expect(requests).toHaveLength(4);
    expect((await getQuota(ids[1]!))?.remaining).toBe(2);
  });

  it("não passa do limite com pedidos simultâneos", async () => {
    const id = await createPiggyBank();
    const all = [EQUAL, GRADUAL, PLATEAU];
    const requests = mockAi(all, all, all, all, all);
    await Promise.all(
      Array.from({ length: 5 }, () => generate(id, FORM, aiApp)),
    );
    expect(requests).toHaveLength(3);
    expect(
      (await getStatuses(id)).filter((status) => status === "OPTION"),
    ).toHaveLength(3);
  });
});
