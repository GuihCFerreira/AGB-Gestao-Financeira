import { z } from "zod";

const optionalString = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  HOST: z.string().default("localhost"),
  PORT: z.coerce.number().int().default(3333),
  DATABASE_URL: z.string().min(1),
  CLERK_SECRET_KEY: z.string().min(1),
  CLERK_JWT_KEY: optionalString.transform((value) =>
    value?.replaceAll("\\n", "\n"),
  ),
  CLERK_WEBHOOK_SIGNING_SECRET: optionalString,
  WEB_ORIGINS: z
    .string()
    .default("http://localhost:3001")
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .pipe(z.array(z.url()).min(1)),
  OPENROUTER_API_KEY: optionalString,
});

export type Env = z.output<typeof envSchema>;

export const parseEnv = (source: NodeJS.ProcessEnv): Env => {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Variáveis de ambiente inválidas:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
};
