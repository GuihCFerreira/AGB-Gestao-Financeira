"use client";

import DataCard from "@/app/_components/data-card";
import { DataTable } from "@/app/_components/ui/data-table";
import {
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_PAYMENT_METHOD_LABELS,
} from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import { formatDate, type Transaction } from "@finance-ai/shared";
import { transactionColumns } from "../_columns";
import TransactionActions from "./transaction-actions";
import TransactionStatus from "./transaction-status";
import TransactionTypeBadge from "./type-badge";

interface TransactionsTableProps {
  transactions: Transaction[];
}

const TransactionsTable = ({ transactions }: TransactionsTableProps) => (
  <DataTable
    columns={transactionColumns}
    data={transactions}
    renderCard={(transaction) => (
      <DataCard
        title={transaction.name}
        value={formatCurrency(transaction.amount)}
        details={[
          formatDate(transaction.date, "short"),
          TRANSACTION_CATEGORY_LABELS[transaction.category],
          TRANSACTION_PAYMENT_METHOD_LABELS[transaction.paymentMethod],
        ]}
        status={
          <>
            <TransactionTypeBadge transaction={transaction} />
            <TransactionStatus transaction={transaction} />
          </>
        }
        actions={<TransactionActions transaction={transaction} />}
      />
    )}
  />
);

export default TransactionsTable;
