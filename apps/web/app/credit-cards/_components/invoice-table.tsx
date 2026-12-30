"use client";

import DataCard from "@/app/_components/data-card";
import PlannedBadge from "@/app/_components/planned-badge";
import FilterableTable from "@/app/_components/filterable-table";
import { TRANSACTION_CATEGORY_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  type InvoiceItem,
} from "@finance-ai/shared";
import { useMemo } from "react";
import { getInvoiceColumns } from "../_columns";
import InvoiceItemActions from "./invoice-item-actions";
import { getInvoiceItemKind, getInvoiceItemType } from "./invoice-item-type";

interface InvoiceTableProps {
  items: InvoiceItem[];
  creditCards: CreditCard[];
}

const InvoiceTable = ({ items, creditCards }: InvoiceTableProps) => {
  const columns = useMemo(() => getInvoiceColumns(creditCards), [creditCards]);
  return (
    <FilterableTable
      columns={columns}
      data={items}
      getType={getInvoiceItemKind}
      renderCard={(item) => (
        <DataCard
          title={item.name}
          value={formatCurrency(item.amount)}
          details={[
            formatDate(item.date),
            TRANSACTION_CATEGORY_LABELS[item.category],
            getInvoiceItemType(item),
          ]}
          status={item.isForecast && <PlannedBadge />}
          actions={<InvoiceItemActions item={item} creditCards={creditCards} />}
        />
      )}
      emptyMessage="Nenhuma despesa nesta fatura."
    />
  );
};

export default InvoiceTable;
