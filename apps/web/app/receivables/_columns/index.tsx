import { formatCurrency } from "@/app/_utils/currency";
import type { Receivable } from "@agb-finance/shared";
import { ColumnDef } from "@tanstack/react-table";
import ReceivableLink from "../_components/receivable-link";
import ReceivableStatusBadge from "../_components/receivable-status-badge";

const MONEY_COLUMNS = [
  { accessorKey: "total", header: "Total" },
  { accessorKey: "myShare", header: "Minha parte" },
  { accessorKey: "receivedTotal", header: "Recebido" },
  { accessorKey: "pendingTotal", header: "Pendente" },
  { accessorKey: "toDepositTotal", header: "A lançar" },
] as const;

export const receivableColumns: ColumnDef<Receivable>[] = [
  {
    accessorKey: "name",
    header: "Nome",
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row: { original: receivable } }) => (
      <ReceivableStatusBadge status={receivable.status} />
    ),
  },
  ...MONEY_COLUMNS.map(({ accessorKey, header }): ColumnDef<Receivable> => ({
    accessorKey,
    header,
    cell: ({ row: { original: receivable } }) =>
      formatCurrency(receivable[accessorKey]),
  })),
  {
    accessorKey: "actions",
    header: "",
    cell: ({ row: { original: receivable } }) => (
      <ReceivableLink receivable={receivable} />
    ),
  },
];
