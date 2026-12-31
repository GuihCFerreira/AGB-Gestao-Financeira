import { auth } from "@clerk/nextjs/server";
import { LayersIcon, PiggyBankIcon, WalletIcon } from "lucide-react";
import { redirect } from "next/navigation";
import PageShell from "../_components/page-shell";
import SummaryCard from "../_components/summary-card";
import { ScrollArea } from "../_components/ui/scroll-area";
import { api } from "../_lib/api";
import PiggyBankList from "./_components/piggy-bank-list";
import UnassignedTable from "./_components/unassigned-table";
import UpsertPiggyBankButton from "./_components/upsert-piggy-bank-button";

const PiggyBanksPage = async () => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const { savedTotal, piggyBanksTotal, unassignedTotal, unassigned } =
    await api.getPiggyBankSummary();

  return (
    <PageShell>
      <div className="flex w-full flex-wrap items-center justify-between gap-3 max-sm:[&>button]:grow">
        <h1 className="text-2xl font-bold">Cofrinhos</h1>
        <UpsertPiggyBankButton />
      </div>
      <ScrollArea className="h-full">
        <div className="space-y-8">
          <div className="grid gap-3 md:grid-cols-3 md:gap-6">
            <SummaryCard
              title="Total guardado"
              amount={savedTotal}
              icon={<WalletIcon size={16} className="text-primary" />}
            />
            <SummaryCard
              title="Em cofrinhos"
              amount={piggyBanksTotal}
              icon={<PiggyBankIcon size={16} />}
            />
            <SummaryCard
              title="Sem cofrinho"
              amount={unassignedTotal}
              icon={<LayersIcon size={16} />}
            />
          </div>
          <PiggyBankList />
          <section className="space-y-4">
            <h2 className="text-lg font-bold">Investimentos sem cofrinho</h2>
            <UnassignedTable investments={unassigned} />
          </section>
        </div>
      </ScrollArea>
    </PageShell>
  );
};

export default PiggyBanksPage;
