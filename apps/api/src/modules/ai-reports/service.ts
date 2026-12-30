import {
  formatDate,
  getMonthDateRange,
  isPlannedDate,
  type Period,
} from "@finance-ai/shared";
import OpenAI from "openai";
import type { AppContext } from "../../app";
import { SAMPLE_REPORT } from "./sample-report";

interface CreateReportParams extends AppContext {
  userId: string;
  period: Period;
}

export const createReport = async ({
  db,
  env,
  userId,
  period,
}: CreateReportParams) => {
  if (!env.OPENAI_API_KEY) return SAMPLE_REPORT;

  const transactions = await db.transaction.findMany({
    where: { userId, date: getMonthDateRange(period) },
  });
  const transactionList = transactions
    .map(
      ({ date, type, amount, category }) =>
        `${formatDate(date)}-${type}-R$${amount}-${category}-${isPlannedDate(date) ? "PREVISTA" : "REALIZADA"}`,
    )
    .join(";");

  const openAi = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const completion = await openAi.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content:
          "Você é um especialista em gestão e organização de finanças pessoais. Você ajuda as pessoas a organizarem melhor as suas finanças.",
      },
      {
        role: "user",
        content: `Gere um relatório com insights sobre as minhas finanças, com dicas e orientações de como melhorar minha vida financeira. As transações estão divididas por ponto e vírgula. A estrutura de cada uma é {DATA}-{TIPO}-{VALOR}-{CATEGORIA}-{SITUAÇÃO}. As previstas ainda não aconteceram, então não as trate como dinheiro já recebido ou gasto. São elas:\n${transactionList}`,
      },
    ],
  });
  return completion.choices[0]?.message.content ?? "";
};
