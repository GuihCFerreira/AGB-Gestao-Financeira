"use client";

import DataCard from "@/app/_components/data-card";
import { usePiggyBanks } from "@/app/_components/piggy-banks-provider";
import { DataTable } from "@/app/_components/ui/data-table";
import { formatCurrency } from "@/app/_utils/currency";
import { formatDate, type Transaction } from "@agb-finance/shared";
import type { ColumnDef } from "@tanstack/react-table";
import MoveInvestmentButton from "./move-investment-button";

const INITIAL_SORTING = [{ id: "date", desc: true }];

const columns: ColumnDef<Transaction>[] = [
  { accessorKey: "name", header: "Nome" },
  {
    accessorKey: "date",
    header: "Data",
    cell: ({ row: { original: investment } }) =>
      formatDate(investment.date, "long"),
  },
  { accessorKey: "categoryName", header: "Categoria" },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: investment } }) =>
      formatCurrency(investment.amount),
  },
  {
    id: "actions",
    header: "",
    cell: ({ row: { original: investment } }) => (
      <MoveInvestmentButton investment={investment} />
    ),
  },
];

const UnassignedTable = ({ investments }: { investments: Transaction[] }) => {
  const canMove = usePiggyBanks().some(({ isArchived }) => !isArchived);
  return (
    <>
      {investments.length > 0 && !canMove && (
        <p className="text-muted-foreground text-sm">
          Crie um cofrinho para poder mover estes investimentos.
        </p>
      )}
      <DataTable
        columns={columns}
        data={investments}
        initialSorting={INITIAL_SORTING}
        renderCard={(investment) => (
          <DataCard
            title={investment.name}
            value={formatCurrency(investment.amount)}
            details={[
              formatDate(investment.date, "short"),
              investment.categoryName,
            ]}
            actions={<MoveInvestmentButton investment={investment} />}
          />
        )}
        emptyMessage="Nenhum investimento fora dos cofrinhos."
      />
    </>
  );
};

export default UnassignedTable;
