import { z } from "zod";

const envSchema = z.object({
  API_URL: z.url(),
  CLERK_SECRET_KEY: z.string().min(1),
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
});

let cachedEnv: z.infer<typeof envSchema> | undefined;

export const getEnv = () => {
  if (cachedEnv) return cachedEnv;

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(
      `Variáveis de ambiente inválidas:\n${z.prettifyError(result.error)}`,
    );
  }

  cachedEnv = result.data;
  return cachedEnv;
};
