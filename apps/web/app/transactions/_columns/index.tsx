"use client";

import { formatDate, Transaction } from "@agb-finance/shared";
import { ColumnDef } from "@tanstack/react-table";
import TransactionTypeBadge from "../_components/type-badge";
import {
  TRANSACTION_PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import TransactionActions from "../_components/transaction-actions";
import TransactionStatus, {
  getTransactionStatusLabel,
} from "../_components/transaction-status";

export const transactionColumns: ColumnDef<Transaction>[] = [
  {
    accessorKey: "name",
    header: "Nome",
  },
  {
    id: "type",
    accessorFn: ({ type }) => TRANSACTION_TYPE_LABELS[type],
    header: "Tipo",
    cell: ({ row: { original: transaction } }) => (
      <TransactionTypeBadge transaction={transaction} />
    ),
  },
  {
    accessorKey: "categoryName",
    header: "Categoria",
  },
  {
    id: "paymentMethod",
    accessorFn: ({ paymentMethod }) =>
      TRANSACTION_PAYMENT_METHOD_LABELS[paymentMethod],
    header: "Método de pagamento",
  },
  {
    accessorKey: "date",
    header: "Data",
    cell: ({ row: { original: transaction } }) =>
      formatDate(transaction.date, "long"),
  },
  {
    id: "status",
    accessorFn: getTransactionStatusLabel,
    header: "Situação",
    cell: ({ row: { original: transaction } }) => (
      <TransactionStatus transaction={transaction} />
    ),
  },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: transaction } }) =>
      formatCurrency(transaction.amount),
  },
  {
    id: "actions",
    header: "",
    cell: ({ row: { original: transaction } }) => (
      <TransactionActions transaction={transaction} />
    ),
  },
];
