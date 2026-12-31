import OpenAI from "openai";

type Messages = OpenAI.Chat.ChatCompletionMessageParam[];

interface ChatOptions {
  /** Força a resposta a seguir um formato JSON. */
  responseFormat?: OpenAI.ResponseFormatJSONSchema;
  requestOptions?: OpenAI.RequestOptions;
}

/** Conversa com o assistente de finanças e devolve o texto da resposta. */
export const askAssistant = async (
  apiKey: string,
  messages: Messages,
  { responseFormat, requestOptions }: ChatOptions = {},
) => {
  const openAi = new OpenAI({ apiKey });
  const completion = await openAi.chat.completions.create(
    {
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "Você é um especialista em gestão e organização de finanças pessoais. Você ajuda as pessoas a organizarem melhor as suas finanças.",
        },
        ...messages,
      ],
      ...(responseFormat && { response_format: responseFormat }),
    },
    requestOptions,
  );
  return completion.choices[0]?.message.content ?? "";
};
