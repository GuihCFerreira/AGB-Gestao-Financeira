import AddTransactionButton from "@/app/_components/add-transaction-button";
import { Card } from "@/app/_components/ui/card";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type Dashboard,
  formatReferenceMonth,
  type Period,
  toReferenceMonth,
} from "@agb-finance/shared";
import { CalendarClockIcon, WalletIcon } from "lucide-react";

interface BalanceCardProps extends Pick<
  Dashboard,
  "realBalance" | "expectedBalance" | "receivablesTotal"
> {
  period: Period;
}

const BalanceCard = ({
  realBalance,
  expectedBalance,
  receivablesTotal,
  period,
}: BalanceCardProps) => (
  <Card className="flex flex-col gap-6 bg-white bg-opacity-5 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
    <div className="flex flex-col gap-4 sm:flex-row sm:gap-12">
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-bold opacity-70">
          <WalletIcon size={16} />
          Saldo real
        </p>
        <p className="text-3xl font-bold xl:text-4xl">
          {formatCurrency(realBalance)}
        </p>
        <p className="text-muted-foreground text-sm">
          O que já foi recebido menos o que já foi pago
        </p>
      </div>
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-bold opacity-70">
          <CalendarClockIcon size={16} />
          Saldo previsto
        </p>
        <p className="text-3xl font-bold xl:text-4xl">
          {formatCurrency(expectedBalance)}
        </p>
        <p className="text-muted-foreground text-sm">
          Até o fim de {formatReferenceMonth(toReferenceMonth(period))}
          {receivablesTotal > 0 &&
            `, com ${formatCurrency(receivablesTotal)} a receber`}
        </p>
      </div>
    </div>
    <AddTransactionButton />
  </Card>
);

export default BalanceCard;
