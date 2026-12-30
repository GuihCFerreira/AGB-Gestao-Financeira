import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app";
import { parseEnv } from "./env";

const env = parseEnv(process.env);
const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
const app = buildApp({ env, db });

const shutdown = async () => {
  await app.close();
  await db.$disconnect();
  process.exit(0);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

try {
  await app.listen({ host: env.HOST, port: env.PORT });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
