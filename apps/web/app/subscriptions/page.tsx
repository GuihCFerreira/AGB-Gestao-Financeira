import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Navbar from "../_components/navbar";
import { ScrollArea } from "../_components/ui/scroll-area";
import { api } from "../_lib/api";
import { formatCurrency } from "../_utils/currency";
import AddSubscriptionButton from "./_components/add-subscription-button";
import SubscriptionsTable from "./_components/subscriptions-table";

const SubscriptionsPage = async () => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const [subscriptions, creditCards] = await Promise.all([
    api.getSubscriptions(),
    api.getCreditCards(),
  ]);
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
          <AddSubscriptionButton creditCards={creditCards} />
        </div>
        <ScrollArea className="h-full">
          <SubscriptionsTable
            subscriptions={subscriptions}
            creditCards={creditCards}
          />
        </ScrollArea>
      </div>
    </>
  );
};

export default SubscriptionsPage;
