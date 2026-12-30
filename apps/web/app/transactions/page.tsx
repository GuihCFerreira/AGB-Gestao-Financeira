import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import AddTransactionButton from "../_components/add-transaction-button";
import PageShell from "../_components/page-shell";
import { ScrollArea } from "../_components/ui/scroll-area";
import { api } from "../_lib/api";
import TransactionsTable from "./_components/transactions-table";

const TransactionsPage = async () => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const transactions = await api.getTransactions();

  return (
    <PageShell>
      <div className="flex w-full flex-wrap items-center justify-between gap-3 max-sm:[&>button]:grow">
        <h1 className="text-2xl font-bold">Transações</h1>
        <AddTransactionButton />
      </div>
      <ScrollArea className="h-full">
        <TransactionsTable transactions={transactions} />
      </ScrollArea>
    </PageShell>
  );
};

export default TransactionsPage;
