import {
  type AiReport,
  type AiReportQuota,
  getCurrentPeriod,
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
import { getRetryAt } from "../src/modules/ai-reports/failures";
import {
  asUser,
  createTestApp,
  db,
  getCategoryId,
  resetDatabase,
} from "./helpers";

const LUNA = "openai/gpt-6-luna";
const HAIKU = "anthropic/claude-haiku-5.5";
const app = createTestApp({ OPENROUTER_API_KEY: "sk-teste" });

/** Um texto é a resposta da IA, e um número, o status de uma falha. */
const mockAi = (...answers: (string | number)[]) => {
  const requests: { model: string; messages: { content: string }[] }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const answer = answers[requests.length] ?? 500;
    requests.push(JSON.parse(init.body));
    return typeof answer === "number"
      ? Response.json({ error: { message: "R$123.45" } }, { status: answer })
      : Response.json({ choices: [{ message: { content: answer } }] });
  });
  return requests;
};
const createReport = (userId = "user_alice", target = app) =>
  target.inject({
    method: "POST",
    url: "/ai-reports",
    headers: asUser(userId),
    payload: getCurrentPeriod(),
  });
const getQuota = async (userId = "user_alice", target = app) =>
  (
    await target.inject({
      url: "/ai-reports/quota",
      headers: asUser(userId),
    })
  ).json<AiReportQuota>();

/** Horário de Brasília, como "30 13:00", em dezembro de 2026. */
const at = (time: string) =>
  new Date(`2026-12-${time.replace(" ", "T")}:00-03:00`);
const setTime = (time: string) => vi.setSystemTime(at(time));
/** Falha nos dois modelos e devolve quando libera. */
const fail = async (time: string) => {
  setTime(time);
  const requests = mockAi(500, 500);
  const response = await createReport();
  expect(response.statusCode).toBe(502);
  expect(requests).toHaveLength(2);
  const { retryAt } = await getQuota();
  return new Date(retryAt!);
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setTime("30 13:00");
  await resetDatabase();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

describe("troca de modelo no relatório", () => {
  it("usa só o principal quando ele responde", async () => {
    await db.transaction.create({
      data: {
        userId: "user_alice",
        name: "Segredo",
        amount: 123.45,
        type: "EXPENSE",
        categoryId: getCategoryId("FOOD"),
        paymentMethod: "PIX",
        date: at("30 12:00"),
      },
    });
    const requests = mockAi("### Resumo");
    const response = await createReport();
    expect(response.statusCode).toBe(200);
    expect(response.json<AiReport>().report).toBe("### Resumo");
    expect(requests.map(({ model }) => model)).toEqual([LUNA]);
    const { content } = requests[0]!.messages.at(-1)!;
    expect(content).toMatch(/-EXPENSE-R\$123\.45-Alimentação-PENDENTE$/);
    expect(content).not.toContain("Segredo");
  });

  it.each([
    ["recusa o pedido", 400],
    ["fica fora do ar", 503],
    ["devolve uma resposta vazia", ""],
  ])("se o Luna %s, o Haiku responde, sem espera", async (_name, answer) => {
    const requests = mockAi(answer, "Do reserva");
    const response = await createReport();
    expect(response.statusCode).toBe(200);
    expect(response.json<AiReport>().report).toBe("Do reserva");
    expect(requests.map(({ model }) => model)).toEqual([LUNA, HAIKU]);
    expect(requests[1]!.messages).toEqual(requests[0]!.messages);
    expect(await getQuota()).toMatchObject({ remaining: 2, retryAt: null });
  });

  it("se os dois falham, avisa a hora, devolve o uso e registra sem dados", async () => {
    const logError = vi.spyOn(app.log, "error");
    const requests = mockAi(500, 429);
    const response = await createReport();
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error:
        "Não foi possível gerar o relatório. Tente novamente a partir de 30/12 às 14:00.",
    });
    expect(requests).toHaveLength(2);
    expect(await getQuota()).toEqual({
      remaining: 3,
      renewsAt: null,
      retryAt: at("30 14:00").toISOString(),
      lastReport: null,
    });
    expect(logError.mock.calls).toEqual([
      [{ model: LUNA, status: 500, fallback: HAIKU }, "A chamada à IA falhou"],
      [{ model: HAIKU, status: 429, fallback: null }, "A chamada à IA falhou"],
    ]);
  });

  it.each([
    ["no principal", [401], 1],
    ["no reserva", [500, 401], 2],
  ])(
    "chave recusada %s pede para conferir a configuração, sem espera",
    async (_name, answers, calls) => {
      const requests = mockAi(...answers);
      const response = await createReport();
      expect(response.statusCode).toBe(502);
      expect(response.json().error).toMatch(/configuração da IA/);
      expect(requests).toHaveLength(calls);
      expect(await db.aiReportFailure.count()).toBe(0);
      expect(await getQuota()).toMatchObject({ remaining: 3, retryAt: null });
    },
  );

  it("sem a chave, mostra o exemplo e não chama a IA", async () => {
    const appWithoutKey = createTestApp();
    const requests = mockAi();
    const response = await createReport("user_alice", appWithoutKey);
    await appWithoutKey.close();
    expect(response.json<AiReport>().report).toContain("Relatório de exemplo");
    expect(requests).toHaveLength(0);
  });
});

describe("espera depois das falhas", () => {
  it("libera em 1h, 6h e 24h, contadas da primeira falha", async () => {
    expect(await fail("30 13:00")).toEqual(at("30 14:00"));
    expect(await fail("30 14:05")).toEqual(at("30 19:00"));
    expect(await fail("30 19:10")).toEqual(at("31 13:00"));
    // Da quarta em diante, 24h depois da mais recente.
    expect(await fail("31 13:30")).toEqual(
      new Date("2027-01-01T13:30:00-03:00"),
    );
  });

  it("pula o prazo que já passou", async () => {
    await fail("30 08:00");
    expect(await fail("30 18:00")).toEqual(at("31 08:00"));
  });

  it.each([
    [2, 25, 49],
    [3, 7, 24],
    [3, 24, 48],
    [4, 30, 54],
  ])(
    "na falha %i, %i horas depois, libera em %i horas",
    (count, now, hours) => {
      const first = at("01 00:00");
      const after = (time: number) =>
        new Date(first.getTime() + time * 3600_000);
      expect(getRetryAt(first, count, after(now))).toEqual(after(hours));
    },
  );

  it("vale na API, para outro servidor, e só para quem falhou", async () => {
    await fail("30 13:00");
    setTime("30 13:59");
    const requests = mockAi("Não deveria chegar");
    // Um app novo não tem nada em memória, como depois de reiniciar.
    const restarted = createTestApp({ OPENROUTER_API_KEY: "sk-teste" });
    const refused = await createReport("user_alice", restarted);
    expect((await getQuota("user_alice", restarted)).retryAt).toBe(
      at("30 14:00").toISOString(),
    );
    await restarted.close();
    expect(refused.statusCode).toBe(429);
    expect(refused.json().error).toMatch(/a partir de 30\/12 às 14:00\.$/);
    expect(requests).toHaveLength(0);
    expect(await db.aiReport.count()).toBe(0);
    expect((await getQuota("user_bob")).retryAt).toBeNull();
    expect((await createReport("user_bob")).statusCode).toBe(200);

    setTime("30 14:00");
    expect((await getQuota()).retryAt).toBeNull();
    // Nada é gerado sozinho quando a espera acaba.
    expect(requests).toHaveLength(1);
  });

  it("um relatório gerado zera a contagem", async () => {
    await fail("30 13:00");
    await fail("30 14:05");
    setTime("30 19:00");
    mockAi("Pronto");
    expect((await createReport()).statusCode).toBe(200);
    expect(await db.aiReportFailure.count()).toBe(0);
    expect(await fail("30 20:00")).toEqual(at("30 21:00"));
  });

  it("dois pedidos simultâneos que falham contam como um", async () => {
    mockAi(500, 500, 500, 500);
    const responses = await Promise.all([createReport(), createReport()]);
    // O segundo pode ser recusado antes, se o primeiro já tiver falhado.
    for (const { statusCode } of responses) {
      expect([502, 429]).toContain(statusCode);
    }
    expect(await db.aiReportFailure.findMany()).toMatchObject([
      { count: 1, retryAt: at("30 14:00") },
    ]);
    expect((await getQuota()).remaining).toBe(3);
  });
});
