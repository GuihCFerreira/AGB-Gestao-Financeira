import PlannedBadge from "@/app/_components/planned-badge";
import StatusBadge from "@/app/_components/status-badge";
import { Button } from "@/app/_components/ui/button";
import { CardContent, CardHeader, CardTitle } from "@/app/_components/ui/card";
import { ScrollArea } from "@/app/_components/ui/scroll-area";
import {
  TRANSACTION_PAYMENT_METHOD_ICONS,
  TRANSACTION_PAYMENT_METHOD_LABELS,
} from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type DashboardEntry,
  DashboardEntryStatus,
  formatDate,
  TransactionType,
} from "@agb-finance/shared";
import Image from "next/image";
import Link from "next/link";
import SettleEntryButton from "./settle-entry-button";

const AMOUNT_COLORS = {
  [TransactionType.DEPOSIT]: "text-primary",
  [TransactionType.EXPENSE]: "text-red-500",
  [TransactionType.INVESTMENT]: "text-white",
};

const Entry = ({
  name,
  type,
  amount,
  paymentMethod,
  date,
  status,
}: DashboardEntry) => (
  <div className="flex items-center justify-between gap-3">
    <div className="flex min-w-0 items-center gap-3">
      <div className="shrink-0 rounded-lg bg-white bg-opacity-[3%] p-3">
        <Image
          alt={TRANSACTION_PAYMENT_METHOD_LABELS[paymentMethod]}
          src={TRANSACTION_PAYMENT_METHOD_ICONS[paymentMethod]}
          height={20}
          width={20}
        />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold" title={name}>
          {name}
        </p>
        <p className="text-muted-foreground text-sm">
          {formatDate(date, "short")}
        </p>
      </div>
    </div>
    <div className="flex shrink-0 flex-col items-end gap-1">
      <p className={`text-sm font-bold ${AMOUNT_COLORS[type]}`}>
        {type === TransactionType.DEPOSIT ? "+" : "-"}
        {formatCurrency(amount)}
      </p>
      {status === DashboardEntryStatus.FORECAST ? (
        <PlannedBadge />
      ) : (
        <StatusBadge
          type={type}
          isSettled={status === DashboardEntryStatus.SETTLED}
        />
      )}
    </div>
  </div>
);

const EntryItem = ({ entry }: { entry: DashboardEntry }) => {
  const content = <Entry {...entry} />;
  if (entry.invoice) {
    const { creditCardId, month } = entry.invoice;
    return (
      <Link
        href={`/credit-cards?card=${creditCardId}&month=${month}`}
        title="Ver a fatura"
        className="block rounded-lg hover:opacity-80"
      >
        {content}
      </Link>
    );
  }
  // Só despesas ficam em aberto.
  if (entry.status === DashboardEntryStatus.PENDING) {
    return <SettleEntryButton entry={entry}>{content}</SettleEntryButton>;
  }
  return content;
};

interface LastTransactionsProps {
  entries: DashboardEntry[];
}

const LastTransactions = ({ entries }: LastTransactionsProps) => (
  <ScrollArea className="rounded-md border">
    <CardHeader className="flex-row items-center justify-between">
      <CardTitle className="font-bold">Últimas Transações</CardTitle>
      <Button className="rounded-full font-bold" variant={"outline"} asChild>
        <Link href="/transactions">Ver Mais </Link>
      </Button>
    </CardHeader>
    <CardContent className="space-y-6">
      {entries.map((entry) => (
        <EntryItem key={entry.id} entry={entry} />
      ))}
    </CardContent>
  </ScrollArea>
);

export default LastTransactions;
