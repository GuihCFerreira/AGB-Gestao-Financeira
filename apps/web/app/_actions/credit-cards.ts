"use server";

import {
  type CreditCardForm,
  creditCardFormSchema,
  creditCardIdSchema,
  type InvoicePaymentForm,
  invoicePaymentFormSchema,
  invoicePaymentIdSchema,
  type PurchaseForm,
  purchaseFormSchema,
  purchaseIdSchema,
  PurchaseScope,
  purchaseScopeSchema,
  type ReceivableUpdate,
  receivableUpdateQuerySchema,
  referenceMonthSchema,
  type UpdatePurchase,
  updatePurchaseSchema,
} from "@agb-finance/shared";
import { revalidatePath } from "next/cache";
import { api, returnConflict } from "@/app/_lib/api";

const revalidateCreditCards = () => {
  revalidatePath("/credit-cards");
  revalidatePath("/subscriptions");
  revalidatePath("/transactions");
  revalidatePath("/receivables", "layout");
  revalidatePath("/");
};

export const createCreditCard = async (params: CreditCardForm) => {
  const result = await returnConflict(() =>
    api.createCreditCard(creditCardFormSchema.parse(params)),
  );
  revalidateCreditCards();
  return result;
};

export const updateCreditCard = async (id: string, params: CreditCardForm) => {
  const result = await returnConflict(() =>
    api.updateCreditCard(
      creditCardIdSchema.parse(id),
      creditCardFormSchema.parse(params),
    ),
  );
  revalidateCreditCards();
  return result;
};

export const deleteCreditCard = async (id: string) => {
  const result = await returnConflict(() =>
    api.deleteCreditCard(creditCardIdSchema.parse(id)),
  );
  revalidateCreditCards();
  return result;
};

export const payInvoice = async (
  creditCardId: string,
  month: string,
  params: InvoicePaymentForm,
) => {
  const result = await returnConflict(() =>
    api.payInvoice(
      creditCardIdSchema.parse(creditCardId),
      referenceMonthSchema.parse(month),
      invoicePaymentFormSchema.parse(params),
    ),
  );
  revalidateCreditCards();
  return result;
};

export const undoInvoicePayment = async (
  creditCardId: string,
  month: string,
  id: string,
) => {
  await api.undoInvoicePayment(
    creditCardIdSchema.parse(creditCardId),
    referenceMonthSchema.parse(month),
    invoicePaymentIdSchema.parse(id),
  );
  revalidateCreditCards();
};

export const createPurchase = async (params: PurchaseForm) => {
  const result = await returnConflict(() =>
    api.createPurchase(purchaseFormSchema.parse(params)),
  );
  revalidateCreditCards();
  return result;
};

export const updatePurchase = async (
  id: string,
  params: UpdatePurchase,
  receivableUpdate?: ReceivableUpdate,
) => {
  const result = await returnConflict(() =>
    api.updatePurchase(
      purchaseIdSchema.parse(id),
      updatePurchaseSchema.parse(params),
      receivableUpdateQuerySchema.parse({ receivableUpdate }).receivableUpdate,
    ),
  );
  revalidateCreditCards();
  return result;
};

export const deletePurchase = async (
  id: string,
  scope: PurchaseScope,
  receivableUpdate?: ReceivableUpdate,
) => {
  const result = await returnConflict(() =>
    api.deletePurchase(
      purchaseIdSchema.parse(id),
      purchaseScopeSchema.parse({ scope }).scope,
      receivableUpdateQuerySchema.parse({ receivableUpdate }).receivableUpdate,
    ),
  );
  revalidateCreditCards();
  return result;
};
