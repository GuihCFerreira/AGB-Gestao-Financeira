import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Navbar from "../_components/navbar";
import { DataTable } from "../_components/ui/data-table";
import { ScrollArea } from "../_components/ui/scroll-area";
import { api } from "../_lib/api";
import { formatCurrency } from "../_utils/currency";
import { subscriptionColumns } from "./_columns";
import AddSubscriptionButton from "./_components/add-subscription-button";

const SubscriptionsPage = async () => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const subscriptions = await api.getSubscriptions();
  const monthlyTotal = subscriptions
    .filter(({ canceledAt, isEnded }) => !canceledAt && !isEnded)
    .reduce((total, { amount }) => total + amount, 0);

  return (
    <>
      <Navbar />
      <div className="flex flex-col space-y-6 overflow-hidden p-6">
        <div className="flex w-full items-center justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold">Assinaturas</h1>
            <p className="text-muted-foreground text-sm">
              Total mensal das ativas:{" "}
              <span className="text-foreground font-bold">
                {formatCurrency(monthlyTotal)}
              </span>
            </p>
          </div>
          <AddSubscriptionButton />
        </div>
        <ScrollArea className="h-full">
          <DataTable
            columns={subscriptionColumns}
            data={subscriptions}
            emptyMessage="Nenhuma assinatura cadastrada."
          />
        </ScrollArea>
      </div>
    </>
  );
};

export default SubscriptionsPage;
