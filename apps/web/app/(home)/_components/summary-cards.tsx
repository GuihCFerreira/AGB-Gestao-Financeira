import SummaryCard from "@/app/_components/summary-card";
import { PENDING_LABEL } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import type { Dashboard, Period } from "@agb-finance/shared";
import { PiggyBankIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import BalanceCard from "./balance-card";

interface SummaryCardsProps {
  dashboard: Dashboard;
  period: Period;
}

const SummaryCards = ({ dashboard, period }: SummaryCardsProps) => {
  const {
    depositsTotal,
    investmentsTotal,
    expensesTotal,
    pendingExpensesTotal,
  } = dashboard;

  return (
    <div className="space-y-6">
      <BalanceCard {...dashboard} period={period} />

      <div className="grid gap-3 md:grid-cols-3 md:gap-6">
        <SummaryCard
          title="Investido"
          amount={investmentsTotal}
          icon={<PiggyBankIcon size={16} />}
        />
        <SummaryCard
          title="Receita"
          amount={depositsTotal}
          icon={<TrendingUpIcon size={16} className="text-primary" />}
        />
        <SummaryCard
          title="Despesas"
          amount={expensesTotal}
          detail={
            pendingExpensesTotal > 0
              ? `${formatCurrency(pendingExpensesTotal)} ${PENDING_LABEL.toLowerCase()}`
              : undefined
          }
          icon={<TrendingDownIcon size={16} className="text-red-500" />}
        />
      </div>
    </div>
  );
};

export default SummaryCards;
