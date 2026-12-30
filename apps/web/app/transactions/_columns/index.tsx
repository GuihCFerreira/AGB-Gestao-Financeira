"use client";

import { formatDate, Transaction } from "@finance-ai/shared";
import { ColumnDef } from "@tanstack/react-table";
import { CreditCardIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/app/_components/ui/button";
import TransactionTypeBadge from "../_components/type-badge";
import {
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_PAYMENT_METHOD_LABELS,
} from "@/app/_constants/transactions";
import PlannedBadge from "@/app/_components/planned-badge";
import EditTransactionButton from "../_components/edit-transaction-button";
import { formatCurrency } from "@/app/_utils/currency";
import DeleteTransactionButton from "../_components/delete-transaction-button";

export const transactionColumns: ColumnDef<Transaction>[] = [
  {
    accessorKey: "name",
    header: "Nome",
  },
  {
    accessorKey: "type",
    header: "Tipo",
    cell: ({ row: { original: transaction } }) => (
      <TransactionTypeBadge transaction={transaction} />
    ),
  },
  {
    accessorKey: "category",
    header: "Categoria",
    cell: ({ row: { original: transaction } }) =>
      TRANSACTION_CATEGORY_LABELS[transaction.category],
  },
  {
    accessorKey: "paymentMethod",
    header: "Método de pagamento",
    cell: ({ row: { original: transaction } }) =>
      TRANSACTION_PAYMENT_METHOD_LABELS[transaction.paymentMethod],
  },
  {
    accessorKey: "date",
    header: "Data",
    cell: ({ row: { original: transaction } }) =>
      formatDate(transaction.date, "long"),
  },
  {
    accessorKey: "isPlanned",
    header: "Situação",
    cell: ({ row: { original: transaction } }) =>
      transaction.isPlanned ? <PlannedBadge /> : "Realizado",
  },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: transaction } }) =>
      formatCurrency(transaction.amount),
  },
  {
    accessorKey: "actions",
    header: "",
    cell: ({ row: { original: transaction } }) => {
      if (transaction.creditCardId) {
        return (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            asChild
          >
            <Link
              href={`/credit-cards?card=${transaction.creditCardId}&month=${transaction.invoiceMonth}`}
              aria-label={`Ver ${transaction.name} na fatura`}
              title="Ver na fatura"
            >
              <CreditCardIcon />
            </Link>
          </Button>
        );
      }
      return (
        <div className="space-x-1">
          <EditTransactionButton transaction={transaction} />
          <DeleteTransactionButton transactionId={transaction.id} />
        </div>
      );
    },
  },
];
