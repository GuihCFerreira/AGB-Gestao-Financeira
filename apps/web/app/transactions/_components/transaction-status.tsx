import StatusBadge from "@/app/_components/status-badge";
import type { Transaction } from "@finance-ai/shared";

interface TransactionStatusProps {
  transaction: Transaction;
}

const TransactionStatus = ({ transaction }: TransactionStatusProps) =>
  transaction.creditCardId ? (
    <span className="text-muted-foreground">Na fatura</span>
  ) : (
    <StatusBadge {...transaction} />
  );

export default TransactionStatus;
