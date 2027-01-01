import PageShell from "@/app/_components/page-shell";
import { Button } from "@/app/_components/ui/button";
import { Card } from "@/app/_components/ui/card";
import { ScrollArea } from "@/app/_components/ui/scroll-area";
import { api, ApiError } from "@/app/_lib/api";
import { formatCurrency } from "@/app/_utils/currency";
import { auth } from "@clerk/nextjs/server";
import { type PiggyBankDetails, piggyBankIdSchema } from "@agb-finance/shared";
import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import EntryButton from "../_components/entry-button";
import HistoryTable from "../_components/history-table";
import PiggyBankActions from "../_components/piggy-bank-actions";
import PiggyBankBadge from "../_components/piggy-bank-badge";
import PiggyBankGoal from "../_components/piggy-bank-goal";
import PlanSection from "../_components/plan-section";

const getPiggyBank = async (id: string): Promise<PiggyBankDetails> => {
  if (!piggyBankIdSchema.safeParse(id).success) notFound();
  try {
    return await api.getPiggyBank(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
};

interface PiggyBankPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ plan?: string | string[] }>;
}

const PiggyBankPage = async ({ params, searchParams }: PiggyBankPageProps) => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const piggyBank = await getPiggyBank((await params).id);
  const { plan } = await searchParams;
  const {
    name,
    isArchived,
    depositedTotal,
    withdrawnTotal,
    available,
    transactions,
  } = piggyBank;

  return (
    <PageShell>
      <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Button
            variant="link"
            className="text-muted-foreground h-auto p-0"
            asChild
          >
            <Link href="/piggy-banks">
              <ChevronLeftIcon />
              Cofrinhos
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="min-w-0 break-words text-2xl font-bold">{name}</h1>
            <PiggyBankBadge piggyBank={piggyBank} />
            <PiggyBankActions piggyBank={piggyBank} />
          </div>
        </div>
        {!isArchived && (
          <div className="flex gap-3 max-sm:[&>button]:flex-1">
            <EntryButton piggyBank={piggyBank} isWithdrawal />
            <EntryButton piggyBank={piggyBank} />
          </div>
        )}
      </div>
      <ScrollArea className="h-full">
        <div className="space-y-6">
          <Card className="space-y-6 p-4 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <div className="space-y-1">
                <p className="text-muted-foreground text-sm">Disponível</p>
                <p className="text-3xl font-bold sm:text-4xl">
                  {formatCurrency(available)}
                </p>
              </div>
              {withdrawnTotal > 0 && (
                <dl className="flex gap-10 text-sm">
                  <div className="space-y-1">
                    <dt className="text-muted-foreground">Total depositado</dt>
                    <dd className="text-lg font-bold">
                      {formatCurrency(depositedTotal)}
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-muted-foreground">Total sacado</dt>
                    <dd className="text-lg font-bold">
                      {formatCurrency(withdrawnTotal)}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
            <PiggyBankGoal piggyBank={piggyBank} />
          </Card>
          <PlanSection piggyBank={piggyBank} isGenerating={plan === "new"} />
          <section className="space-y-4">
            <h2 className="text-lg font-bold">Histórico</h2>
            <HistoryTable entries={transactions} />
          </section>
        </div>
      </ScrollArea>
    </PageShell>
  );
};

export default PiggyBankPage;
