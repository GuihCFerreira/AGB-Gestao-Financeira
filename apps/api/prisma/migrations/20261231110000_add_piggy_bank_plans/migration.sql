-- CreateEnum
CREATE TYPE "PiggyBankPlanModel" AS ENUM ('EQUAL', 'GRADUAL', 'PLATEAU');

-- AlterTable
ALTER TABLE "PiggyBank" ADD COLUMN     "activePlanId" TEXT;

-- CreateTable
CREATE TABLE "PiggyBankPlan" (
    "id" TEXT NOT NULL,
    "piggyBankId" TEXT NOT NULL,
    "model" "PiggyBankPlanModel" NOT NULL,
    "startMonth" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "monthlyCeiling" DECIMAL(10,2),
    "amounts" BIGINT[],
    "summary" TEXT,
    "strength" TEXT,
    "caution" TEXT,
    "isSelectable" BOOLEAN NOT NULL DEFAULT true,
    "chosenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PiggyBankPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiPlanGeneration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cycleStartedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiPlanGeneration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PiggyBankPlan_piggyBankId_idx" ON "PiggyBankPlan"("piggyBankId");

-- CreateIndex
CREATE INDEX "AiPlanGeneration_userId_cycleStartedAt_idx" ON "AiPlanGeneration"("userId", "cycleStartedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PiggyBank_activePlanId_key" ON "PiggyBank"("activePlanId");

-- AddForeignKey
ALTER TABLE "PiggyBank" ADD CONSTRAINT "PiggyBank_activePlanId_fkey" FOREIGN KEY ("activePlanId") REFERENCES "PiggyBankPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PiggyBankPlan" ADD CONSTRAINT "PiggyBankPlan_piggyBankId_fkey" FOREIGN KEY ("piggyBankId") REFERENCES "PiggyBank"("id") ON DELETE CASCADE ON UPDATE CASCADE;

