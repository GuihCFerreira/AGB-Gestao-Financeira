import { auth } from "@clerk/nextjs/server";
import {
  addMonths,
  getCurrentPeriod,
  periodSchema,
  toReferenceMonth,
} from "@agb-finance/shared";
import { redirect } from "next/navigation";
import MonthNavigation from "../_components/month-navigation";
import PageShell from "../_components/page-shell";
import { ScrollArea } from "../_components/ui/scroll-area";
import { api } from "../_lib/api";
import AiReportButton from "./_components/ai-report-button";
import ExpensesPerCategory from "./_components/expenses-per-category";
import LastTransactions from "./_components/last-transactions";
import MonthPicker from "./_components/month-picker";
import SummaryCards from "./_components/summary-cards";
import TransactionsPieChart from "./_components/transactions-pie-chart";
import { getMonthHref } from "./_utils/month-href";

interface HomeProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const Home = async ({ searchParams }: HomeProps) => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const { data: period } = periodSchema.safeParse({
    ...getCurrentPeriod(),
    ...(await searchParams),
  });
  if (!period) redirect("/");

  const month = toReferenceMonth(period);
  const [dashboard, aiReportQuota] = await Promise.all([
    api.getDashboard(period),
    api.getAiReportQuota(),
  ]);

  return (
    // Entre lg e xl, os blocos ficam em uma coluna, que rola inteira.
    <PageShell className="lg:max-xl:overflow-y-auto">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">Dashboard</h1>
        <AiReportButton key={month} period={period} quota={aiReportQuota} />
        <MonthNavigation
          month={month}
          previous={{
            href: getMonthHref(addMonths(month, -1)),
            label: "Mês anterior",
          }}
          next={{
            href: getMonthHref(addMonths(month, 1)),
            label: "Próximo mês",
          }}
        >
          <MonthPicker key={month} period={period} />
        </MonthNavigation>
      </div>
      <div className="grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[2fr,1fr] xl:overflow-hidden">
        {/* No desktop, a coluna ocupa a altura toda e rola se a tela for baixa. */}
        <ScrollArea className="xl:[&>[data-radix-scroll-area-viewport]>div]:h-full">
          <div className="flex flex-col gap-6 xl:h-full">
            <SummaryCards dashboard={dashboard} period={period} />
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:min-h-[460px] xl:flex-1 xl:grid-rows-1">
              <TransactionsPieChart {...dashboard} />
              <ExpensesPerCategory
                expensesPerCategory={dashboard.totalExpensePerCategory}
              />
            </div>
          </div>
        </ScrollArea>
        <LastTransactions entries={dashboard.entries} />
      </div>
    </PageShell>
  );
};

export default Home;
