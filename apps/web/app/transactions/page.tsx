import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import AddTransactionButton from "../_components/add-transaction-button";
import PageShell from "../_components/page-shell";
import TableFilters, {
  TableFiltersProvider,
} from "../_components/table-filters";
import {
  TRANSACTION_CATEGORY_OPTIONS,
  TRANSACTION_TYPE_OPTIONS,
} from "../_constants/transactions";
import { api } from "../_lib/api";
import { TRANSACTION_STATUS_OPTIONS } from "./_components/transaction-status";
import TransactionsTable from "./_components/transactions-table";

const TransactionsPage = async () => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const transactions = await api.getTransactions();

  return (
    <PageShell>
      <TableFiltersProvider>
        <div className="flex w-full flex-wrap items-center gap-3 max-sm:[&>button:last-child]:basis-full">
          <h1 className="mr-auto text-2xl font-bold">Transações</h1>
          <TableFilters
            typeOptions={TRANSACTION_TYPE_OPTIONS}
            categoryOptions={TRANSACTION_CATEGORY_OPTIONS}
            statusOptions={TRANSACTION_STATUS_OPTIONS}
          />
          <AddTransactionButton />
        </div>
        <TransactionsTable transactions={transactions} />
      </TableFiltersProvider>
    </PageShell>
  );
};

export default TransactionsPage;
