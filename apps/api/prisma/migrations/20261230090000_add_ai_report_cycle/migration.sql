-- DropIndex
DROP INDEX "AiReport_userId_createdAt_idx";

-- AlterTable
ALTER TABLE "AiReport" ADD COLUMN     "cycleStartedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "AiReport_userId_cycleStartedAt_idx" ON "AiReport"("userId", "cycleStartedAt");
