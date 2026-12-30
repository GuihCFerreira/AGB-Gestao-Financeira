-- AlterTable
ALTER TABLE "Transaction" DROP COLUMN "isLocked",
ADD COLUMN     "settledOn" TEXT;

-- CreateTable
CREATE TABLE "InvoicePayment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "creditCardId" TEXT NOT NULL,
    "invoiceMonth" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "date" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoicePayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InvoicePayment_userId_date_idx" ON "InvoicePayment"("userId", "date");

-- CreateIndex
CREATE INDEX "InvoicePayment_creditCardId_invoiceMonth_idx" ON "InvoicePayment"("creditCardId", "invoiceMonth");

-- AddForeignKey
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_creditCardId_fkey" FOREIGN KEY ("creditCardId") REFERENCES "CreditCard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

