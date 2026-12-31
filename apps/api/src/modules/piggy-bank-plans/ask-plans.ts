import {
  getPlanProblem,
  type PiggyBankPlanModel,
  type PiggyBankPlanTexts,
  type PlanGoal,
} from "@finance-ai/shared";
import { z } from "zod";
import { askAssistant, AssistantError } from "../../lib/assistant";

/** Nomes dos modelos na conversa com a IA. */
const MODEL_NAMES = {
  EQUAL: "igual",
  GRADUAL: "crescente_gradual",
  PLATEAU: "crescente_patamar",
} as const satisfies Record<PiggyBankPlanModel, string>;

/** Uma geração tem no máximo duas chamadas, e a pessoa espera por elas. */
const TIMEOUT = 45_000;
const ATTEMPTS = 2;

const textSchema = z
  .string()
  .trim()
  .min(1)
  .transform((text) => text.slice(0, 500));
const answerSchema = z.object({
  planos: z.array(
    z.object({
      modelo: z.enum(MODEL_NAMES),
      valoresEmCentavos: z.array(z.number()),
      resumo: textSchema,
      pontoPositivo: textSchema,
      pontoDeAtencao: textSchema,
    }),
  ),
});

const TEXT = { type: "string" };
const PLAN_PROPERTIES = {
  modelo: { type: "string", enum: Object.values(MODEL_NAMES) },
  valoresEmCentavos: { type: "array", items: { type: "integer" } },
  resumo: TEXT,
  pontoPositivo: TEXT,
  pontoDeAtencao: TEXT,
};
const RESPONSE_FORMAT = {
  type: "json_schema" as const,
  json_schema: {
    name: "planos",
    strict: true,
    schema: {
      type: "object",
      properties: {
        planos: {
          type: "array",
          items: {
            type: "object",
            properties: PLAN_PROPERTIES,
            required: Object.keys(PLAN_PROPERTIES),
            additionalProperties: false,
          },
        },
      },
      required: ["planos"],
      additionalProperties: false,
    },
  },
};

const formatCents = (cents: number) =>
  `R$ ${(cents / 100).toFixed(2).replace(".", ",")} (${cents} centavos)`;

/** Só leva o valor, os meses, o teto e os modelos. */
const getPrompt = (
  { total, months, ceiling }: PlanGoal,
  models: PiggyBankPlanModel[],
) => `Crie planos mensais para eu guardar dinheiro.

Valor a planejar: ${formatCents(total)}
Quantidade de meses: ${months}
Teto mensal: ${ceiling === null ? "sem teto" : formatCents(ceiling)}
Modelos solicitados: ${models.map((model) => MODEL_NAMES[model]).join(", ")}

Regras:
- "igual": mesmo valor todos os meses; só o último pode variar, para fechar os centavos.
- "crescente_gradual": cada mês maior que o anterior.
- "crescente_patamar": primeiros meses menores, pelo menos 1 mês de transição e depois valor igual até o fim, por pelo menos metade dos meses.
- A soma dos meses deve ser exatamente o valor a planejar.
- Nenhum mês pode ser zero, negativo ou maior que o teto.
- Nos modelos crescentes, prefira múltiplos de R$ 10.

Para cada plano, escreva um resumo curto, um ponto positivo e um ponto de atenção.
Responda somente no formato JSON solicitado, com os valores em centavos.`;

const parseAnswer = (content: string) => {
  try {
    return answerSchema.parse(JSON.parse(content)).planos;
  } catch {
    return null;
  }
};

export interface AskedPlan {
  amounts: number[];
  texts: PiggyBankPlanTexts;
}

interface AskPlansParams {
  apiKey: string;
  goal: PlanGoal;
  models: PiggyBankPlanModel[];
  onError: (error: AssistantError) => void;
}

/**
 * Pede os planos à IA e, uma vez, a correção dos que vierem errados. Devolve só
 * os que passaram na conferência, então pode faltar algum ou todos.
 */
export const askPlans = async ({
  apiKey,
  goal,
  models,
  onError,
}: AskPlansParams) => {
  const plans = new Map<PiggyBankPlanModel, AskedPlan>();
  const messages: Parameters<typeof askAssistant>[1] = [
    { role: "user", content: getPrompt(goal, models) },
  ];

  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    let content: string;
    try {
      content = await askAssistant(apiKey, messages, {
        model: "anthropic/claude-haiku-5.5",
        responseFormat: RESPONSE_FORMAT,
        timeout: TIMEOUT,
      });
    } catch (error) {
      if (!(error instanceof AssistantError)) throw error;
      onError(error);
      break;
    }

    const answers = parseAnswer(content);
    const problems: string[] = [];
    for (const model of models) {
      if (plans.has(model)) continue;
      const name = MODEL_NAMES[model];
      const answer = answers?.find(({ modelo }) => modelo === name);
      const problem = answer
        ? getPlanProblem(model, answer.valoresEmCentavos, goal)
        : "faltou este plano, no formato JSON solicitado";
      if (!answer || problem) {
        problems.push(`- "${name}": ${problem}.`);
        continue;
      }
      plans.set(model, {
        amounts: answer.valoresEmCentavos,
        texts: {
          summary: answer.resumo,
          strength: answer.pontoPositivo,
          caution: answer.pontoDeAtencao,
        },
      });
    }
    if (problems.length === 0) break;
    messages.push(
      { role: "assistant", content },
      {
        role: "user",
        content: `Estes planos têm erros:\n${problems.join("\n")}\nCorrija e responda no mesmo formato, somente com eles.`,
      },
    );
  }
  return plans;
};
