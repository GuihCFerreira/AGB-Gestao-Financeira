import {
  getPlanProblem,
  type PiggyBankPlanModel,
  type PiggyBankPlanTexts,
  type PlanGoal,
} from "@agb-finance/shared";
import type { FastifyBaseLogger } from "fastify";
import { z } from "zod";
import {
  askAssistant,
  AssistantError,
  type AssistantModel,
  type AssistantModels,
  askWithFallback,
} from "../../lib/assistant";

const AI_MODELS: AssistantModels = [
  "anthropic/claude-haiku-5.5",
  "openai/gpt-6-luna",
];

/** Nomes dos modelos na conversa com a IA. */
const MODEL_NAMES = {
  EQUAL: "igual",
  GRADUAL: "crescente_gradual",
  PLATEAU: "crescente_patamar",
} as const satisfies Record<PiggyBankPlanModel, string>;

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
/**
 * O Haiku recusa schemas com limites, como `minimum`, `multipleOf` e `maxItems`.
 * Quem confere as quantidades e os valores é o `getPlanProblem`.
 */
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

/** `null` se a resposta não for um JSON completo, no formato pedido. */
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
  log: FastifyBaseLogger;
}

/**
 * Pede os planos à IA. O reserva só recebe os que o principal não entregou
 * certos. Devolve os que passaram na conferência, então pode faltar algum ou
 * todos.
 */
export const askPlans = async ({
  apiKey,
  goal,
  models,
  log,
}: AskPlansParams) => {
  const plans = new Map<PiggyBankPlanModel, AskedPlan>();

  const askMissing = async (aiModel: AssistantModel) => {
    const missing = models.filter((model) => !plans.has(model));
    const content = await askAssistant(
      apiKey,
      [{ role: "user", content: getPrompt(goal, missing) }],
      { model: aiModel, responseFormat: RESPONSE_FORMAT },
    );
    const answers = parseAnswer(content);
    if (!answers) {
      throw new AssistantError("A IA não seguiu o formato JSON", aiModel);
    }

    const refused: string[] = [];
    for (const model of missing) {
      const name = MODEL_NAMES[model];
      const [answer, repeated] = answers.filter(
        ({ modelo }) => modelo === name,
      );
      if (
        !answer ||
        repeated ||
        getPlanProblem(model, answer.valoresEmCentavos, goal)
      ) {
        refused.push(name);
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
    if (refused.length > 0) {
      // O log não leva o problema de cada um, que cita valores do cofrinho.
      throw new AssistantError(
        `A IA errou os planos: ${refused.join(", ")}`,
        aiModel,
      );
    }
  };

  try {
    await askWithFallback(AI_MODELS, askMissing, log);
  } catch (error) {
    // Os planos certos continuam valendo, e o que falta é calculado por código.
    if (!(error instanceof AssistantError)) throw error;
  }
  return plans;
};
