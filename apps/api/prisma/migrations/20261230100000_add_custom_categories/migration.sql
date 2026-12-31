-- CreateEnum
CREATE TYPE "CategoryRole" AS ENUM ('DEFAULT', 'REIMBURSEMENT');

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "CategoryRole",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- Categorias fixas de antes, com os nomes que apareciam na tela.
CREATE TEMPORARY TABLE "_OldCategory" ("key" TEXT, "name" TEXT, "role" "CategoryRole") ON COMMIT DROP;
INSERT INTO "_OldCategory" VALUES
    ('HOUSING', 'Moradia', NULL),
    ('TRANSPORTATION', 'Transporte', NULL),
    ('FOOD', 'Alimentação', NULL),
    ('ENTERTAINMENT', 'Entretenimento', NULL),
    ('HEALTH', 'Saúde', NULL),
    ('UTILITY', 'Utilidades', NULL),
    ('SALARY', 'Salário', NULL),
    ('REIMBURSEMENT', 'Reembolso', 'REIMBURSEMENT'),
    ('EDUCATION', 'Educação', NULL),
    ('OTHER', 'Outros', 'DEFAULT');

-- Quem já usa o app recebe a própria cópia. Os demais, no primeiro acesso.
INSERT INTO "Category" ("id", "userId", "name", "role", "updatedAt")
SELECT 'c' || replace(gen_random_uuid()::text, '-', ''), "users"."userId", "_OldCategory"."name", "_OldCategory"."role", CURRENT_TIMESTAMP
FROM (SELECT "userId" FROM "Transaction" UNION SELECT "userId" FROM "Subscription") AS "users"
CROSS JOIN "_OldCategory";

-- Troca a categoria fixa pela cadastrada.
ALTER TABLE "Transaction" ADD COLUMN "categoryId" TEXT;
ALTER TABLE "Subscription" ADD COLUMN "categoryId" TEXT;

UPDATE "Transaction" SET "categoryId" = "Category"."id"
FROM "Category" JOIN "_OldCategory" ON "_OldCategory"."name" = "Category"."name"
WHERE "Category"."userId" = "Transaction"."userId" AND "_OldCategory"."key" = "Transaction"."category"::text;

UPDATE "Subscription" SET "categoryId" = "Category"."id"
FROM "Category" JOIN "_OldCategory" ON "_OldCategory"."name" = "Category"."name"
WHERE "Category"."userId" = "Subscription"."userId" AND "_OldCategory"."key" = "Subscription"."category"::text;

ALTER TABLE "Transaction" ALTER COLUMN "categoryId" SET NOT NULL, DROP COLUMN "category";
ALTER TABLE "Subscription" ALTER COLUMN "categoryId" SET NOT NULL, DROP COLUMN "category";

-- DropEnum
DROP TYPE "TransactionCategory";

-- CreateIndex
CREATE UNIQUE INDEX "Category_userId_name_key" ON "Category"("userId", "name");
CREATE UNIQUE INDEX "Category_userId_role_key" ON "Category"("userId", "role");
CREATE INDEX "Transaction_categoryId_idx" ON "Transaction"("categoryId");
CREATE INDEX "Subscription_categoryId_idx" ON "Subscription"("categoryId");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
