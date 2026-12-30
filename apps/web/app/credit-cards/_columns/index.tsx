import PlannedBadge from "@/app/_components/planned-badge";
import { TRANSACTION_CATEGORY_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  type InvoiceItem,
} from "@finance-ai/shared";
import { ColumnDef } from "@tanstack/react-table";
import InvoiceItemActions from "../_components/invoice-item-actions";

export const getInvoiceItemType = ({ purchase }: InvoiceItem) => {
  if (!purchase) return "Assinatura";
  const { installment, installments } = purchase;
  return installments > 1
    ? `Parcela ${installment}/${installments}`
    : "À vista";
};

export const getInvoiceColumns = (
  creditCards: CreditCard[],
): ColumnDef<InvoiceItem>[] => [
  {
    accessorKey: "date",
    header: "Data",
    cell: ({ row: { original: item } }) => formatDate(item.date),
  },
  {
    accessorKey: "name",
    header: "Descrição",
    cell: ({ row: { original: item } }) => (
      <div className="flex items-center gap-2">
        {item.name}
        {item.isForecast && <PlannedBadge />}
      </div>
    ),
  },
  {
    accessorKey: "category",
    header: "Categoria",
    cell: ({ row: { original: item } }) =>
      TRANSACTION_CATEGORY_LABELS[item.category],
  },
  {
    accessorKey: "purchase",
    header: "Tipo",
    cell: ({ row: { original: item } }) => getInvoiceItemType(item),
  },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: item } }) => formatCurrency(item.amount),
  },
  {
    accessorKey: "actions",
    header: "",
    cell: ({ row: { original: item } }) => (
      <InvoiceItemActions item={item} creditCards={creditCards} />
    ),
  },
];
