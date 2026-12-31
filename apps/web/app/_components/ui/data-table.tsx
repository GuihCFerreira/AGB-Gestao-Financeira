"use client";

import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type Row,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { type ReactNode, useState } from "react";

import { Button } from "./button";
import { SortControl, SortIcon } from "./sort-control";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

const collator = new Intl.Collator("pt-BR", { numeric: true });

/** Compara números pelo valor e textos em ordem alfabética, com acentos. */
const compareRows = <TData,>(a: Row<TData>, b: Row<TData>, id: string) => {
  const [first, second] = [a.getValue(id), b.getValue(id)];
  return typeof first === "number" && typeof second === "number"
    ? first - second
    : collator.compare(String(first), String(second));
};

const ARIA_SORT_VALUES = { asc: "ascending", desc: "descending" } as const;

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  /** Versão de cada linha abaixo de `lg`, onde as colunas não cabem. */
  renderCard: (item: TData) => ReactNode;
  emptyMessage?: string;
  /** Ordem inicial. Sem ela, a tabela não pode ser reordenada. */
  initialSorting?: SortingState;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  renderCard,
  emptyMessage = "Nenhuma transação encontrada.",
  initialSorting,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting ?? []);
  const table = useReactTable({
    data,
    columns,
    defaultColumn: { sortingFn: compareRows },
    enableSorting: Boolean(initialSorting),
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const sortableColumns = table
    .getAllLeafColumns()
    .filter((column) => column.getCanSort());
  const [currentSort] = sorting;

  return (
    <div className="rounded-md border">
      {currentSort && data.length > 0 && (
        <SortControl
          className="border-b p-4 lg:hidden"
          options={sortableColumns.map(({ id, columnDef }) => ({
            id,
            label: String(columnDef.header),
          }))}
          value={currentSort}
          onChange={(sort) => setSorting([sort])}
        />
      )}
      <ul className="divide-y lg:hidden">
        {table.getRowModel().rows.map((row) => (
          <li key={row.id} className="p-4">
            {renderCard(row.original)}
          </li>
        ))}
        {data.length === 0 && (
          <li className="p-8 text-center text-sm">{emptyMessage}</li>
        )}
      </ul>
      <div className="hidden lg:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const { column } = header;
                  const content = header.isPlaceholder
                    ? null
                    : flexRender(column.columnDef.header, header.getContext());
                  if (!column.getCanSort()) {
                    return <TableHead key={header.id}>{content}</TableHead>;
                  }
                  const direction = column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        direction ? ARIA_SORT_VALUES[direction] : "none"
                      }
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3"
                        onClick={() =>
                          column.toggleSorting(direction === "asc")
                        }
                      >
                        {content}
                        <SortIcon direction={direction} />
                      </Button>
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
