import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// No Windows, a API em execução trava a engine do Prisma, e gerar o cliente de
// novo falha com EPERM. Por isso, ele só é gerado quando o schema muda.
const schemaPath = fileURLToPath(new URL("schema.prisma", import.meta.url));
const clientPath = createRequire(import.meta.url).resolve("@prisma/client");
// O Prisma guarda junto do cliente o schema que usou.
const generatedSchemaPath = join(
  dirname(clientPath),
  "../../.prisma/client/schema.prisma",
);

const isUpToDate =
  existsSync(generatedSchemaPath) &&
  readFileSync(generatedSchemaPath).equals(readFileSync(schemaPath));

if (isUpToDate) {
  console.log("O cliente do Prisma já está atualizado.");
} else {
  try {
    execSync("prisma generate", { stdio: "inherit" });
  } catch {
    console.error(
      "Não foi possível gerar o cliente do Prisma. Se o erro for EPERM, pare o `pnpm dev` e tente de novo.",
    );
    process.exitCode = 1;
  }
}
