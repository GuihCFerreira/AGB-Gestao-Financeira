"use client";

import { isBetweenDays, type TransactionCategory } from "@finance-ai/shared";
import { type ComponentProps, useMemo } from "react";
import { ALL, useTableFilters } from "./table-filters";
import { DataTable } from "./ui/data-table";
import { ScrollArea } from "./ui/scroll-area";

const INITIAL_SORTING = [{ id: "date", desc: true }];

interface FilterableTableProps<TData> extends Omit<
  ComponentProps<typeof DataTable<TData, unknown>>,
  "initialSorting"
> {
  getType: (item: TData) => string;
  getStatus?: (item: TData) => string;
}

/**
 * Tabela que segue o `TableFilters` da página e começa pelos itens mais
 * recentes. As colunas precisam ter uma com o id `date`.
 */
const FilterableTable = <
  TData extends { date: string; category: TransactionCategory },
>({
  data,
  getType,
  getStatus,
  emptyMessage,
  ...tableProps
}: FilterableTableProps<TData>) => {
  const { filters } = useTableFilters();
  const filteredData = useMemo(
    () =>
      data.filter(
        (item) =>
          (filters.type === ALL || getType(item) === filters.type) &&
          (filters.category === ALL || item.category === filters.category) &&
          (filters.status === ALL || getStatus?.(item) === filters.status) &&
          isBetweenDays(item.date, filters.from, filters.to),
      ),
    [data, filters, getType, getStatus],
  );

  return (
    <ScrollArea className="h-full">
      <DataTable
        {...tableProps}
        data={filteredData}
        initialSorting={INITIAL_SORTING}
        emptyMessage={
          data.length > 0 ? "Nenhum item com esses filtros." : emptyMessage
        }
      />
    </ScrollArea>
  );
};

export default FilterableTable;
