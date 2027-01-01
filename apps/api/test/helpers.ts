import { createSign, generateKeyPairSync } from "node:crypto";
import { CategoryRole } from "@agb-finance/shared";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "../src/app";
import { parseEnv } from "../src/env";
import { testDatabaseUrl } from "./database";

const createKeys = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
const clerkKeys = createKeys();
const unknownKeys = createKeys();

export const WEB_ORIGIN = "http://localhost:3001";
export const WEBHOOK_SECRET = `whsec_${Buffer.from("segredo-de-teste-do-webhook").toString("base64")}`;

export const db = new PrismaClient({ datasourceUrl: testDatabaseUrl });

export const createTestApp = (env: Record<string, string> = {}) =>
  buildApp({
    db,
    env: parseEnv({
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      CLERK_SECRET_KEY: "sk_test_fake",
      CLERK_JWT_KEY: clerkKeys.publicKey
        .export({ type: "spki", format: "pem" })
        .toString(),
      CLERK_WEBHOOK_SIGNING_SECRET: WEBHOOK_SECRET,
      WEB_ORIGINS: WEB_ORIGIN,
      ...env,
    }),
  });

interface TokenOptions {
  claims?: Record<string, unknown>;
  signedByUnknownKey?: boolean;
}

/** Gera um token no mesmo formato do token de sessão do Clerk. */
export const createToken = (
  userId: string,
  { claims, signedByUnknownKey }: TokenOptions = {},
) => {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const content = [
    // "cat" é a categoria que o Clerk dá aos tokens de sessão.
    encode({
      alg: "RS256",
      typ: "JWT",
      kid: "ins_test",
      cat: "cl_B7d4PD111AAA",
    }),
    encode({
      azp: WEB_ORIGIN,
      exp: now + 60,
      iat: now,
      iss: "https://example.clerk.accounts.dev",
      nbf: now - 10,
      sid: "sess_test",
      sub: userId,
      ...claims,
    }),
  ].join(".");
  const { privateKey } = signedByUnknownKey ? unknownKeys : clerkKeys;
  const signature = createSign("RSA-SHA256")
    .update(content)
    .sign(privateKey, "base64url");
  return `${content}.${signature}`;
};

export const asUser = (userId: string) => ({
  authorization: `Bearer ${createToken(userId)}`,
});

const TEST_CATEGORIES = {
  EDUCATION: { name: "Educação", role: null },
  ENTERTAINMENT: { name: "Entretenimento", role: null },
  FOOD: { name: "Alimentação", role: null },
  HEALTH: { name: "Saúde", role: null },
  HOUSING: { name: "Moradia", role: null },
  PIGGY_BANK: { name: "Cofrinho", role: CategoryRole.PIGGY_BANK },
  OTHER: { name: "Outros", role: CategoryRole.DEFAULT },
  REIMBURSEMENT: { name: "Reembolso", role: CategoryRole.REIMBURSEMENT },
  SALARY: { name: "Salário", role: null },
  TRANSPORTATION: { name: "Transporte", role: null },
};
type CategoryKey = keyof typeof TEST_CATEGORIES;

/** Id previsível de uma categoria de teste, no formato de um cuid. */
export const getCategoryId = (key: CategoryKey, userId = "user_alice") =>
  `c${userId}${key}`.replaceAll("_", "").toLowerCase();

/** Categoria como aparece nas respostas. */
export const withCategory = (key: CategoryKey) => ({
  categoryId: getCategoryId(key),
  categoryName: TEST_CATEGORIES[key].name,
});

export const resetDatabase = () =>
  db.$transaction([
    db.receivable.deleteMany(),
    db.transaction.deleteMany(),
    db.invoicePayment.deleteMany(),
    db.purchase.deleteMany(),
    db.subscription.deleteMany(),
    db.creditCard.deleteMany(),
    db.aiReport.deleteMany(),
    db.aiReportFailure.deleteMany(),
    db.aiPlanGeneration.deleteMany(),
    db.category.deleteMany(),
    db.piggyBank.deleteMany(),
    db.category.createMany({
      data: ["user_alice", "user_bob"].flatMap((userId) =>
        Object.entries(TEST_CATEGORIES).map(([key, category]) => ({
          ...category,
          id: getCategoryId(key as CategoryKey, userId),
          userId,
        })),
      ),
    }),
  ]);
