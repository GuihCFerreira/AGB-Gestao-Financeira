import { formatCurrency } from "@/app/_utils/currency";
import type { DashboardTotals } from "@finance-ai/shared";
import {
  PiggyBankIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  WalletIcon,
} from "lucide-react";
import SummaryCard from "./summary-card";

interface SummaryCardsProps extends DashboardTotals {
  planned: DashboardTotals;
}

const getPlannedDetail = (amount: number) =>
  amount > 0 ? `${formatCurrency(amount)} previsto` : undefined;

const SummaryCards = ({
  balance,
  depositsTotal,
  investmentsTotal,
  expensesTotal,
  planned,
}: SummaryCardsProps) => {
  const hasPlanned =
    planned.depositsTotal + planned.investmentsTotal + planned.expensesTotal >
    0;

  return (
    <div className="space-y-6">
      <SummaryCard
        title={hasPlanned ? "Saldo previsto" : "Saldo"}
        amount={balance}
        detail={
          hasPlanned
            ? `Realizado até hoje: ${formatCurrency(balance - planned.balance)}`
            : undefined
        }
        icon={<WalletIcon size={16} />}
        size="large"
      />

      <div className="grid grid-cols-3 gap-6">
        <SummaryCard
          title="Investido"
          amount={investmentsTotal}
          detail={getPlannedDetail(planned.investmentsTotal)}
          icon={<PiggyBankIcon size={16} />}
        />
        <SummaryCard
          title="Receita"
          amount={depositsTotal}
          detail={getPlannedDetail(planned.depositsTotal)}
          icon={<TrendingUpIcon size={16} className="text-primary" />}
        />
        <SummaryCard
          title="Despesas"
          amount={expensesTotal}
          detail={getPlannedDetail(planned.expensesTotal)}
          icon={<TrendingDownIcon size={16} className="text-red-500" />}
        />
      </div>
    </div>
  );
};

export default SummaryCards;
