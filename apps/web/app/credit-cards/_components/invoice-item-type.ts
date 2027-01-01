import type { InvoiceItem } from "@agb-finance/shared";

const InvoiceItemKind = {
  SINGLE: "SINGLE",
  INSTALLMENT: "INSTALLMENT",
  SUBSCRIPTION: "SUBSCRIPTION",
} as const;

const SINGLE_LABEL = "À vista";
const SUBSCRIPTION_LABEL = "Assinatura";

export const INVOICE_ITEM_KIND_OPTIONS = [
  { value: InvoiceItemKind.SINGLE, label: SINGLE_LABEL },
  { value: InvoiceItemKind.INSTALLMENT, label: "Parcelada" },
  { value: InvoiceItemKind.SUBSCRIPTION, label: SUBSCRIPTION_LABEL },
];

export const getInvoiceItemKind = ({ purchase }: InvoiceItem) => {
  if (!purchase) return InvoiceItemKind.SUBSCRIPTION;
  return purchase.installments > 1
    ? InvoiceItemKind.INSTALLMENT
    : InvoiceItemKind.SINGLE;
};

export const getInvoiceItemType = ({ purchase }: InvoiceItem) => {
  if (!purchase) return SUBSCRIPTION_LABEL;
  const { installment, installments } = purchase;
  return installments > 1
    ? `Parcela ${installment}/${installments}`
    : SINGLE_LABEL;
};
