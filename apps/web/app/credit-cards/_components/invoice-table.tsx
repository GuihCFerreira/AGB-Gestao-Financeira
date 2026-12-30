"use client";

import { DataTable } from "@/app/_components/ui/data-table";
import type { CreditCard, InvoiceItem } from "@finance-ai/shared";
import { useMemo } from "react";
import { getInvoiceColumns } from "../_columns";

interface InvoiceTableProps {
  items: InvoiceItem[];
  creditCards: CreditCard[];
}

const InvoiceTable = ({ items, creditCards }: InvoiceTableProps) => {
  const columns = useMemo(() => getInvoiceColumns(creditCards), [creditCards]);
  return (
    <DataTable
      columns={columns}
      data={items}
      emptyMessage="Nenhuma despesa nesta fatura."
    />
  );
};

export default InvoiceTable;
