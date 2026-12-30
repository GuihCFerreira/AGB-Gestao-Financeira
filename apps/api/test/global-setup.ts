import { execSync } from "node:child_process";
import { testDatabaseUrl } from "./database";

export default () => {
  // Cria o banco de testes, se preciso, e aplica as migrations.
  execSync("prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
    stdio: ["ignore", "ignore", "inherit"],
  });
};
