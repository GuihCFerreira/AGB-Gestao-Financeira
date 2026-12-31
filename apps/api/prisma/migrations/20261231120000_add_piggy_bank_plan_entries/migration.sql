-- CreateTable
CREATE TABLE "PiggyBankPlanEntry" (
    "id" SERIAL NOT NULL,
    "planId" TEXT NOT NULL,
    "transactionId" TEXT,
    "month" TEXT,
    "distributes" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PiggyBankPlanEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PiggyBankPlanEntry_transactionId_key" ON "PiggyBankPlanEntry"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "PiggyBankPlanEntry_planId_month_key" ON "PiggyBankPlanEntry"("planId", "month");

-- AddForeignKey
ALTER TABLE "PiggyBankPlanEntry" ADD CONSTRAINT "PiggyBankPlanEntry_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PiggyBankPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PiggyBankPlanEntry" ADD CONSTRAINT "PiggyBankPlanEntry_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Os depósitos feitos depois da escolha de um plano que já estava ativo entram
-- como extras, na ordem em que foram registrados.
INSERT INTO "PiggyBankPlanEntry" ("planId", "transactionId")
SELECT p."id", t."id"
FROM "PiggyBank" b
JOIN "PiggyBankPlan" p ON p."id" = b."activePlanId"
JOIN "Transaction" t ON t."piggyBankId" = b."id"
WHERE t."type" = 'INVESTMENT' AND t."createdAt" > p."chosenAt"
ORDER BY t."createdAt", t."id";
