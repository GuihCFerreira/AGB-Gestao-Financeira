import StatusBadge from "@/app/_components/status-badge";
import { PENDING_LABEL, SETTLED_LABEL } from "@/app/_constants/transactions";
import { type Transaction, TransactionType } from "@agb-finance/shared";

const INVOICE_LABEL = "Na fatura";

export const TRANSACTION_STATUS_OPTIONS = [
  SETTLED_LABEL,
  PENDING_LABEL,
  INVOICE_LABEL,
].map((label) => ({ value: label, label }));

/** Situação como texto, para ordenar e filtrar. Vazia nos tipos que não têm. */
export const getTransactionStatusLabel = ({
  creditCardId,
  type,
  isSettled,
}: Transaction) => {
  if (creditCardId) return INVOICE_LABEL;
  if (type !== TransactionType.EXPENSE) return "";
  return isSettled ? SETTLED_LABEL : PENDING_LABEL;
};

interface TransactionStatusProps {
  transaction: Transaction;
}

const TransactionStatus = ({ transaction }: TransactionStatusProps) =>
  transaction.creditCardId ? (
    <span className="text-muted-foreground">{INVOICE_LABEL}</span>
  ) : (
    <StatusBadge {...transaction} />
  );

export default TransactionStatus;
