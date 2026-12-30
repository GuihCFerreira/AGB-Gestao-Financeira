import AddTransactionButton from "@/app/_components/add-transaction-button";
import { Card } from "@/app/_components/ui/card";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type Dashboard,
  formatReferenceMonth,
  type Period,
  toReferenceMonth,
} from "@finance-ai/shared";
import { CalendarClockIcon, WalletIcon } from "lucide-react";

interface BalanceCardProps extends Pick<
  Dashboard,
  "realBalance" | "expectedBalance"
> {
  period: Period;
}

const BalanceCard = ({
  realBalance,
  expectedBalance,
  period,
}: BalanceCardProps) => (
  <Card className="flex items-center justify-between bg-white bg-opacity-5 p-6">
    <div className="flex gap-12">
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-bold opacity-70">
          <WalletIcon size={16} />
          Saldo real
        </p>
        <p className="text-4xl font-bold">{formatCurrency(realBalance)}</p>
        <p className="text-muted-foreground text-sm">
          O que já foi recebido menos o que já foi pago
        </p>
      </div>
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-bold opacity-70">
          <CalendarClockIcon size={16} />
          Saldo previsto
        </p>
        <p className="text-4xl font-bold">{formatCurrency(expectedBalance)}</p>
        <p className="text-muted-foreground text-sm">
          Até o fim de {formatReferenceMonth(toReferenceMonth(period))}
        </p>
      </div>
    </div>
    <AddTransactionButton />
  </Card>
);

export default BalanceCard;
