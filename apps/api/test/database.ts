export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5433/finance_ai_test";

// Os testes apagam todos os dados, então nunca podem rodar em outro banco.
if (!new URL(testDatabaseUrl).pathname.endsWith("_test")) {
  throw new Error(
    'O nome do banco em TEST_DATABASE_URL deve terminar em "_test"',
  );
}
