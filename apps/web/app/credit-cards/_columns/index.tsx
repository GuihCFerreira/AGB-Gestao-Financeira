import PlannedBadge from "@/app/_components/planned-badge";
import { Button } from "@/app/_components/ui/button";
import { TRANSACTION_CATEGORY_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  type InvoiceItem,
} from "@finance-ai/shared";
import { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import PurchaseActions from "../_components/purchase-actions";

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
    cell: ({ row: { original: item } }) => {
      if (!item.purchase) return "Assinatura";
      const { installment, installments } = item.purchase;
      return installments > 1
        ? `Parcela ${installment}/${installments}`
        : "À vista";
    },
  },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: item } }) => formatCurrency(item.amount),
  },
  {
    accessorKey: "actions",
    header: "",
    cell: ({ row: { original: item } }) => {
      if (!item.purchase) {
        return (
          <Button variant="link" className="text-muted-foreground px-0" asChild>
            <Link href="/subscriptions">Ver assinaturas</Link>
          </Button>
        );
      }
      if (!item.purchase.hasEditable) {
        return (
          <span className="text-muted-foreground text-sm">
            Fatura fechada ou paga
          </span>
        );
      }
      return (
        <PurchaseActions
          item={{ ...item, purchase: item.purchase }}
          creditCards={creditCards}
        />
      );
    },
  },
];
