import {
  formatDate,
  getMonthDateRange,
  type Period,
  toReferenceMonth,
} from "@finance-ai/shared";
import type { Transaction } from "@prisma/client";
import type { AppContext } from "../../app";
import { askAssistant } from "../../lib/assistant";
import { SAMPLE_REPORT } from "./sample-report";

interface CreateReportParams extends AppContext {
  userId: string;
  period: Period;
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
}: CreateReportParams) => {
  if (!env.OPENROUTER_API_KEY) return SAMPLE_REPORT;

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

  return askAssistant(env.OPENROUTER_API_KEY, [
    {
      role: "user",
      content: `Gere um relatório com insights sobre as minhas finanças, com dicas e orientações de como melhorar minha vida financeira. As transações estão divididas por ponto e vírgula. A estrutura de cada uma é {DATA}-{TIPO}-{VALOR}-{CATEGORIA}-{SITUAÇÃO}. As pendentes ainda não foram pagas ou recebidas, e as da fatura são compras do cartão de crédito que vence no mês. São elas:\n${transactionList}`,
    },
  ]);
};
