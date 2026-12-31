import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { askAssistant, AssistantError } from "../src/lib/assistant";

const MESSAGES = [{ role: "user" as const, content: "Gastei R$ 987" }];
const RESPONSE_FORMAT = {
  type: "json_schema" as const,
  json_schema: { name: "teste", strict: true, schema: { type: "object" } },
};

/** Simula o OpenRouter e guarda o que foi enviado. */
const mockAi = (answer: () => Response | Promise<Response>) => {
  const ask = vi.fn<typeof fetch>(async () => answer());
  vi.stubGlobal("fetch", ask);
  return ask;
};
const toAnswer = (content: string | null) => () =>
  Response.json({ choices: [{ message: { content } }] });
const getRequest = (ask: ReturnType<typeof mockAi>) => {
  const [url, init] = ask.mock.calls[0]!;
  return {
    url: String(url),
    headers: new Headers(init?.headers),
    body: JSON.parse(String(init?.body)),
  };
};
const getError = async (options?: Parameters<typeof askAssistant>[2]) => {
  const error = await askAssistant("sk-segredo", MESSAGES, options).catch(
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(AssistantError);
  return error as AssistantError;
};

afterEach(() => vi.unstubAllGlobals());

describe("askAssistant", () => {
  it("chama o OpenRouter com o modelo e o esforço padrão", async () => {
    const ask = mockAi(toAnswer("Olá"));
    expect(await askAssistant("sk-segredo", MESSAGES)).toBe("Olá");
    const { url, headers, body } = getRequest(ask);
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(headers.get("authorization")).toBe("Bearer sk-segredo");
    // A lista exata garante que `temperature`, `top_p` e `top_k` não são enviados.
    expect(body).toEqual({
      model: "openai/gpt-6-luna",
      reasoning: { effort: "low" },
      messages: [
        { role: "system", content: expect.stringContaining("finanças") },
        ...MESSAGES,
      ],
    });
  });

  it("aceita outro modelo e só usa provedores com JSON estruturado", async () => {
    const ask = mockAi(toAnswer('{"ok":true}'));
    const content = await askAssistant("sk-segredo", MESSAGES, {
      model: "anthropic/claude-haiku-5.5",
      effort: "medium",
      responseFormat: RESPONSE_FORMAT,
    });
    expect(JSON.parse(content)).toEqual({ ok: true });
    expect(getRequest(ask).body).toEqual({
      model: "anthropic/claude-haiku-5.5",
      reasoning: { effort: "medium" },
      messages: expect.any(Array),
      response_format: RESPONSE_FORMAT,
      provider: { require_parameters: true },
    });
  });

  const failure = { code: 502, message: "Falhou em: Gastei R$ 987" };
  it.each<[string, () => Response, number | undefined]>([
    [
      "chamada recusada",
      () => Response.json({ error: failure }, { status: 402 }),
      402,
    ],
    ["falha com status 200", () => Response.json({ error: failure }), 502],
    [
      "falha depois de parte do texto",
      () =>
        Response.json({
          choices: [{ message: { content: "Come" }, error: failure }],
        }),
      502,
    ],
    ["texto vazio", toAnswer(""), 200],
    ["só espaços", toAnswer(" \n"), 200],
    ["sem texto", toAnswer(null), 200],
    ["sem opções", () => Response.json({ choices: [] }), 200],
    ["página no lugar do JSON", () => new Response("<html>"), 200],
    ["sem conexão", () => Response.error(), undefined],
  ])("%s vira um erro sem a chave e sem a conversa", async (...args) => {
    const [, answer, status] = args;
    const ask = mockAi(answer);
    const error = await getError();
    expect(error).toMatchObject({ model: "openai/gpt-6-luna", status });
    expect(error.cause).toBeUndefined();
    const details = JSON.stringify({ ...error, message: error.message });
    expect(details).not.toMatch(/segredo|987/);
    expect(ask).toHaveBeenCalledOnce();
  });

  it("desiste no limite, mesmo que a resposta já tenha começado", async () => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.write(" ");
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const realFetch = fetch;
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      realFetch(`http://localhost:${port}`, init),
    );
    try {
      const error = await getError({ timeout: 200 });
      expect(error.message).toBe("A IA não respondeu a tempo");
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});
