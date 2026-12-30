-- No cartão, a cobrança da assinatura passa a ser única por fatura, e não pelo
-- mês do calendário.
UPDATE "Transaction" SET "referenceMonth" = NULL WHERE "creditCardId" IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_subscriptionId_creditCardId_invoiceMonth_key" ON "Transaction"("subscriptionId", "creditCardId", "invoiceMonth");
