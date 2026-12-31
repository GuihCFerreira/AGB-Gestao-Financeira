-- CreateTable
CREATE TABLE "PiggyBank" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "targetAmount" DECIMAL(10,2),
    "endDate" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PiggyBank_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN "piggyBankId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "PiggyBank_userId_name_key" ON "PiggyBank"("userId", "name");
CREATE INDEX "Transaction_piggyBankId_idx" ON "Transaction"("piggyBankId");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_piggyBankId_fkey" FOREIGN KEY ("piggyBankId") REFERENCES "PiggyBank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Categoria dos cofrinhos para quem já tem as iniciais. Se a pessoa já criou
-- uma com esse nome, ela fica como está, e a nova leva outro.
INSERT INTO "Category" ("id", "userId", "name", "role", "updatedAt")
SELECT
    'c' || replace(gen_random_uuid()::text, '-', ''),
    "users"."userId",
    CASE WHEN EXISTS (
        SELECT 1 FROM "Category"
        WHERE "Category"."userId" = "users"."userId" AND lower("Category"."name") = 'cofrinho'
    ) THEN 'Cofrinho (guardado)' ELSE 'Cofrinho' END,
    'PIGGY_BANK',
    CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "userId" FROM "Category") AS "users";
