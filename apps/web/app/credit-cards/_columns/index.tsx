import PlannedBadge from "@/app/_components/planned-badge";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  type InvoiceItem,
} from "@agb-finance/shared";
import { ColumnDef } from "@tanstack/react-table";
import InvoiceItemActions from "../_components/invoice-item-actions";
import { getInvoiceItemType } from "../_components/invoice-item-type";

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
    accessorKey: "categoryName",
    header: "Categoria",
  },
  {
    id: "type",
    accessorFn: getInvoiceItemType,
    header: "Tipo",
  },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: item } }) => formatCurrency(item.amount),
  },
  {
    id: "actions",
    header: "",
    cell: ({ row: { original: item } }) => (
      <InvoiceItemActions item={item} creditCards={creditCards} />
    ),
  },
];
