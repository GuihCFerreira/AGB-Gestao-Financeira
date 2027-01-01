"use client";

import DataCard from "@/app/_components/data-card";
import { Badge } from "@/app/_components/ui/badge";
import { DataTable } from "@/app/_components/ui/data-table";
import TransactionActions from "@/app/transactions/_components/transaction-actions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  formatDate,
  type Transaction,
  TransactionType,
} from "@agb-finance/shared";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDownToLineIcon, ArrowUpFromLineIcon } from "lucide-react";

const isWithdrawal = ({ type }: Transaction) =>
  type === TransactionType.DEPOSIT;

const EntryBadge = ({ entry }: { entry: Transaction }) =>
  isWithdrawal(entry) ? (
    <Badge
      variant="outline"
      className="pointer-events-none gap-1 text-amber-400"
    >
      <ArrowUpFromLineIcon size={12} />
      Saque
    </Badge>
  ) : (
    <Badge variant="outline" className="text-primary pointer-events-none gap-1">
      <ArrowDownToLineIcon size={12} />
      Depósito
    </Badge>
  );

const getSignedAmount = (entry: Transaction) =>
  `${isWithdrawal(entry) ? "-" : "+"}${formatCurrency(entry.amount)}`;

const columns: ColumnDef<Transaction>[] = [
  {
    accessorKey: "type",
    header: "Operação",
    cell: ({ row: { original: entry } }) => <EntryBadge entry={entry} />,
  },
  { accessorKey: "name", header: "Nome" },
  {
    accessorKey: "date",
    header: "Data",
    cell: ({ row: { original: entry } }) => formatDate(entry.date, "long"),
  },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: entry } }) => (
      <span
        className={`font-bold ${isWithdrawal(entry) ? "text-amber-400" : "text-primary"}`}
      >
        {getSignedAmount(entry)}
      </span>
    ),
  },
  {
    id: "actions",
    header: "",
    cell: ({ row: { original: entry } }) => (
      <TransactionActions transaction={entry} />
    ),
  },
];

const HistoryTable = ({ entries }: { entries: Transaction[] }) => (
  <DataTable
    columns={columns}
    data={entries}
    renderCard={(entry) => (
      <DataCard
        title={entry.name}
        value={getSignedAmount(entry)}
        details={[formatDate(entry.date, "short")]}
        status={<EntryBadge entry={entry} />}
        actions={<TransactionActions transaction={entry} />}
      />
    )}
    emptyMessage="Nenhum depósito ainda."
  />
);

export default HistoryTable;
