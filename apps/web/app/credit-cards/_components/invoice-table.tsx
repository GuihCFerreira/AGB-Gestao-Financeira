"use client";

import DataCard from "@/app/_components/data-card";
import PlannedBadge from "@/app/_components/planned-badge";
import { DataTable } from "@/app/_components/ui/data-table";
import { TRANSACTION_CATEGORY_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  type InvoiceItem,
} from "@finance-ai/shared";
import { useMemo } from "react";
import { getInvoiceColumns, getInvoiceItemType } from "../_columns";
import InvoiceItemActions from "./invoice-item-actions";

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
