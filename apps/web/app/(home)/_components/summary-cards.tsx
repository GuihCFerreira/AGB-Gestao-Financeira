import { PENDING_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type Dashboard,
  type Period,
  TransactionType,
} from "@finance-ai/shared";
import { PiggyBankIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import BalanceCard from "./balance-card";
import SummaryCard from "./summary-card";

interface SummaryCardsProps {
  dashboard: Dashboard;
  period: Period;
}

const getPendingDetail = (type: TransactionType, amount: number) =>
  amount > 0
    ? `${formatCurrency(amount)} ${PENDING_LABELS[type].toLowerCase()}`
    : undefined;

const SummaryCards = ({ dashboard, period }: SummaryCardsProps) => {
  const { depositsTotal, investmentsTotal, expensesTotal, pending } = dashboard;

  return (
    <div className="space-y-6">
      <BalanceCard {...dashboard} period={period} />

      <div className="grid gap-3 md:grid-cols-3 md:gap-6">
        <SummaryCard
          title="Investido"
          amount={investmentsTotal}
          detail={getPendingDetail(
            TransactionType.INVESTMENT,
            pending.investmentsTotal,
          )}
          icon={<PiggyBankIcon size={16} />}
        />
        <SummaryCard
          title="Receita"
          amount={depositsTotal}
          detail={getPendingDetail(
            TransactionType.DEPOSIT,
            pending.depositsTotal,
          )}
          icon={<TrendingUpIcon size={16} className="text-primary" />}
        />
        <SummaryCard
          title="Despesas"
          amount={expensesTotal}
          detail={getPendingDetail(
            TransactionType.EXPENSE,
            pending.expensesTotal,
          )}
          icon={<TrendingDownIcon size={16} className="text-red-500" />}
        />
      </div>
    </div>
  );
};

export default SummaryCards;
