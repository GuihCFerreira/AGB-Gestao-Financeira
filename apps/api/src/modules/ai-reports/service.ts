import {
  formatDate,
  getMonthDateRange,
  type Period,
  toReferenceMonth,
} from "@agb-finance/shared";
import type { Transaction } from "@prisma/client";
import type { FastifyBaseLogger } from "fastify";
import type { AppContext } from "../../app";
import {
  askAssistant,
  type AssistantModels,
  askWithFallback,
} from "../../lib/assistant";
import { SAMPLE_REPORT } from "./sample-report";

const AI_MODELS: AssistantModels = [
  "openai/gpt-6-luna",
  "anthropic/claude-haiku-5.5",
];

interface CreateReportParams extends AppContext {
  userId: string;
  period: Period;
  log: FastifyBaseLogger;
}

const getSituation = ({
  creditCardId,
  settledOn,
}: Pick<Transaction, "creditCardId" | "settledOn">) => {
  if (creditCardId) return "FATURA";
  return settledOn ? "REALIZADA" : "PENDENTE";
};

export const createReport = async ({
  db,
  env,
  userId,
  period,
  log,
}: CreateReportParams) => {
  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) return SAMPLE_REPORT;

  const transactions = await db.transaction.findMany({
    where: {
      userId,
      // No cartão, vale o mês em que a fatura vence, como no dashboard.
      OR: [
        { creditCardId: null, date: getMonthDateRange(period) },
        { invoiceMonth: toReferenceMonth(period) },
      ],
    },
    include: { category: true },
  });
  const transactionList = transactions
    .map(
      ({ date, type, amount, category, ...transaction }) =>
        `${formatDate(date)}-${type}-R$${amount}-${category.name}-${getSituation(transaction)}`,
    )
    .join(";");

  const content = `Gere um relatório com insights sobre as minhas finanças, com dicas e orientações de como melhorar minha vida financeira. As transações estão divididas por ponto e vírgula. A estrutura de cada uma é {DATA}-{TIPO}-{VALOR}-{CATEGORIA}-{SITUAÇÃO}. As pendentes ainda não foram pagas ou recebidas, e as da fatura são compras do cartão de crédito que vence no mês. São elas:\n${transactionList}`;
  return askWithFallback(
    AI_MODELS,
    (model) => askAssistant(apiKey, [{ role: "user", content }], { model }),
    log,
  );
};
