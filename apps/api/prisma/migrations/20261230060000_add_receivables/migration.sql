-- CreateEnum
CREATE TYPE "ReceivableSplit" AS ENUM ('EQUAL', 'MANUAL');

-- CreateTable
CREATE TABLE "Receivable" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "myName" TEXT NOT NULL,
    "split" "ReceivableSplit" NOT NULL,
    "totalAmount" DECIMAL(10,2),
    "transactionId" TEXT,
    "purchaseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Receivable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceivablePerson" (
    "id" TEXT NOT NULL,
    "receivableId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "paidOn" TEXT,
    "depositId" TEXT,

    CONSTRAINT "ReceivablePerson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Receivable_transactionId_key" ON "Receivable"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "Receivable_purchaseId_key" ON "Receivable"("purchaseId");

-- CreateIndex
CREATE INDEX "Receivable_userId_idx" ON "Receivable"("userId");

-- CreateIndex
CREATE INDEX "ReceivablePerson_receivableId_idx" ON "ReceivablePerson"("receivableId");

-- CreateIndex
CREATE INDEX "ReceivablePerson_depositId_idx" ON "ReceivablePerson"("depositId");

-- AddForeignKey
ALTER TABLE "Receivable" ADD CONSTRAINT "Receivable_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receivable" ADD CONSTRAINT "Receivable_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceivablePerson" ADD CONSTRAINT "ReceivablePerson_receivableId_fkey" FOREIGN KEY ("receivableId") REFERENCES "Receivable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceivablePerson" ADD CONSTRAINT "ReceivablePerson_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

