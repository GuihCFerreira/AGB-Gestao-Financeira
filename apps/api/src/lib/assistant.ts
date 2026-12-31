import type { FastifyBaseLogger } from "fastify";
import OpenAI from "openai";

type Messages = OpenAI.Chat.ChatCompletionMessageParam[];

export type AssistantModel = "openai/gpt-6-luna" | "anthropic/claude-haiku-5.5";

type ReasoningEffort = "low" | "medium" | "high";

/** Uma geração faz até duas chamadas, então espera no máximo o dobro disso. */
const CALL_TIMEOUT = 45_000;

/** Parâmetros do OpenRouter que não existem nos tipos do SDK da OpenAI. */
interface OpenRouterParams {
  reasoning?: { effort: ReasoningEffort };
  provider?: { require_parameters?: boolean };
}

/** O OpenRouter pode responder 200 e trazer a falha dentro da resposta. */
interface OpenRouterFailure {
  error?: { code?: number };
}

interface ChatOptions {
  model?: AssistantModel;
  effort?: ReasoningEffort;
  /** Força a resposta a seguir um formato JSON. */
  responseFormat?: OpenAI.ResponseFormatJSONSchema;
  /** Tempo máximo da chamada inteira, em milissegundos. */
  timeout?: number;
}

/**
 * Falha da IA. Só guarda o que pode ir para o log, porque o erro original pode
 * repetir trechos da conversa.
 */
export class AssistantError extends Error {
  constructor(
    message: string,
    readonly model: AssistantModel,
    readonly status?: number,
  ) {
    super(message);
  }

  /** A chave foi recusada. É a mesma nos dois modelos, então não há reserva. */
  get isConfigError() {
    return this.status === 401;
  }
}

/** O modelo principal e o reserva. */
export type AssistantModels = readonly [AssistantModel, AssistantModel];

/**
 * Tenta com o modelo principal e, se ele falhar, com o reserva, uma vez cada. O
 * log diz para qual reserva a falha passou, ou `null` se não havia mais nenhum.
 */
export const askWithFallback = async <T>(
  [main, fallback]: AssistantModels,
  ask: (model: AssistantModel) => Promise<T>,
  log: FastifyBaseLogger,
): Promise<T> => {
  const handleFailure = (error: unknown, next: AssistantModel | null) => {
    if (!(error instanceof AssistantError)) throw error;
    const { model, status, message, isConfigError } = error;
    const nextModel = isConfigError ? null : next;
    log.error({ model, status, fallback: nextModel }, message);
    if (!nextModel) throw error;
  };

  try {
    return await ask(main);
  } catch (error) {
    handleFailure(error, fallback);
  }
  try {
    return await ask(fallback);
  } catch (error) {
    handleFailure(error, null);
    throw error;
  }
};

/**
 * Conversa com o assistente de finanças, pelo OpenRouter, e devolve o texto da
 * resposta. Qualquer falha, até uma resposta vazia, vira um AssistantError.
 */
export const askAssistant = async (
  apiKey: string,
  messages: Messages,
  {
    model = "openai/gpt-6-luna",
    effort = "low",
    responseFormat,
    timeout = CALL_TIMEOUT,
  }: ChatOptions = {},
) => {
  const openRouter = new OpenAI({
    apiKey,
    baseURL: "https://openrouter.ai/api/v1",
    // Uma nova tentativa pode esperar o tempo que o provedor pedir, além do limite.
    maxRetries: 0,
  });
  // O `temperature`, o `top_p` e o `top_k` ficam de fora: o Haiku recusa valores
  // fora do padrão.
  const body: OpenAI.Chat.ChatCompletionCreateParamsNonStreaming &
    OpenRouterParams = {
    model,
    messages: [
      {
        role: "system",
        content:
          "Você é um especialista em gestão e organização de finanças pessoais. Você ajuda as pessoas a organizarem melhor as suas finanças.",
      },
      ...messages,
    ],
    reasoning: { effort },
    ...(responseFormat && {
      response_format: responseFormat,
      // Só usa provedores que aceitam JSON estruturado.
      provider: { require_parameters: true },
    }),
  };

  // O `timeout` do SDK só vale até os cabeçalhos, e o OpenRouter pode enviá-los
  // antes de a resposta ficar pronta.
  const signal = AbortSignal.timeout(timeout);
  let completion: OpenAI.Chat.ChatCompletion & OpenRouterFailure;
  try {
    completion = await openRouter.chat.completions.create(body, { signal });
  } catch (error) {
    throw new AssistantError(
      signal.aborted ? "A IA não respondeu a tempo" : "A chamada à IA falhou",
      model,
      error instanceof OpenAI.APIError ? error.status : undefined,
    );
  }

  const choice:
    (OpenAI.Chat.ChatCompletion.Choice & OpenRouterFailure) | undefined =
    completion.choices?.[0];
  const failure = completion.error ?? choice?.error;
  if (failure) {
    throw new AssistantError(
      "A IA falhou no meio da resposta",
      model,
      failure.code,
    );
  }
  const content = choice?.message?.content;
  if (!content?.trim()) {
    throw new AssistantError("A IA devolveu uma resposta vazia", model, 200);
  }
  return content;
};
