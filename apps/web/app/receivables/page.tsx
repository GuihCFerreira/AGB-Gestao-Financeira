import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import PageShell from "../_components/page-shell";
import { ScrollArea } from "../_components/ui/scroll-area";
import { api } from "../_lib/api";
import { formatCurrency } from "../_utils/currency";
import AddReceivableButton from "./_components/add-receivable-button";
import ReceivablesTable from "./_components/receivables-table";

const ReceivablesPage = async () => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const [receivables, expenses] = await Promise.all([
    api.getReceivables(),
    api.getLinkableExpenses(),
  ]);
  const pendingTotal = receivables.reduce(
    (total, receivable) => total + receivable.pendingTotal,
    0,
  );

  return (
    <PageShell>
      <div className="flex w-full flex-wrap items-center justify-between gap-3 max-sm:[&>button]:grow">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Contas a receber</h1>
          <p className="text-muted-foreground text-sm">
            Ainda me devem:{" "}
            <span className="text-foreground font-bold">
              {formatCurrency(pendingTotal)}
            </span>
          </p>
        </div>
        <AddReceivableButton expenses={expenses} />
      </div>
      <ScrollArea className="h-full">
        <ReceivablesTable receivables={receivables} />
      </ScrollArea>
    </PageShell>
  );
};

export default ReceivablesPage;
