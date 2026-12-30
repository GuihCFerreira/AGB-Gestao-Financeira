import { TransactionType } from "@finance-ai/shared";
import { PENDING_LABELS, SETTLED_LABELS } from "@/app/_constants/transactions";
import { Badge } from "./ui/badge";

interface StatusBadgeProps {
  type: TransactionType;
  isSettled: boolean;
}

const StatusBadge = ({ type, isSettled }: StatusBadgeProps) => {
  if (type === TransactionType.DEPOSIT) return null;
  return (
    <Badge
      variant="outline"
      className={`pointer-events-none whitespace-nowrap ${isSettled ? "text-primary" : "text-amber-400"}`}
    >
      {(isSettled ? SETTLED_LABELS : PENDING_LABELS)[type]}
    </Badge>
  );
};

export default StatusBadge;
