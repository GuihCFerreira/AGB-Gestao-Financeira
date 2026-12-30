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
import StatusBadge from "@/app/_components/status-badge";
import EditTransactionButton from "../_components/edit-transaction-button";
import { formatCurrency } from "@/app/_utils/currency";
import DeleteTransactionButton from "../_components/delete-transaction-button";
import SettleTransactionButton from "../_components/settle-transaction-button";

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
    accessorKey: "isSettled",
    header: "Situação",
    cell: ({ row: { original: transaction } }) =>
      transaction.creditCardId ? (
        <span className="text-muted-foreground">Na fatura</span>
      ) : (
        <StatusBadge {...transaction} />
      ),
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
          <div className="flex justify-end">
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
          </div>
        );
      }
      return (
        <div className="flex justify-end gap-1">
          {!transaction.isSettled && (
            <SettleTransactionButton transaction={transaction} />
          )}
          <EditTransactionButton transaction={transaction} />
          <DeleteTransactionButton transactionId={transaction.id} />
        </div>
      );
    },
  },
];
