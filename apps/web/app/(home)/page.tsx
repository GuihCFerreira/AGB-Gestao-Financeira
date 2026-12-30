import { auth } from "@clerk/nextjs/server";
import { getCurrentPeriod, periodSchema } from "@finance-ai/shared";
import { redirect } from "next/navigation";
import Navbar from "../_components/navbar";
import { api } from "../_lib/api";
import AiReportButton from "./_components/ai-report-button";
import ExpensesPerCategory from "./_components/expenses-per-category";
import LastTransactions from "./_components/last-transactions";
import SummaryCards from "./_components/summary-cards";
import TimeSelect from "./_components/time-select";
import TransactionsPieChart from "./_components/transactions-pie-chart";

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

  const dashboard = await api.getDashboard(period);

  return (
    <>
      <Navbar />
      <div className="flex h-full flex-col space-y-6 overflow-hidden p-6">
        <div className="flex justify-between">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <div className="flex items-center gap-3">
            <AiReportButton
              key={`${period.year}-${period.month}`}
              period={period}
            />
            <TimeSelect period={period} />
          </div>
        </div>
        <div className="grid h-full grid-cols-[2fr,1fr] gap-6 overflow-hidden">
          <div className="flex flex-col gap-6 overflow-hidden">
            <SummaryCards dashboard={dashboard} period={period} />
            <div className="grid h-full grid-cols-3 grid-rows-1 gap-6 overflow-hidden">
              <TransactionsPieChart {...dashboard} />
              <ExpensesPerCategory
                expensesPerCategory={dashboard.totalExpensePerCategory}
              />
            </div>
          </div>
          <LastTransactions entries={dashboard.entries} />
        </div>
      </div>
    </>
  );
};

export default Home;
