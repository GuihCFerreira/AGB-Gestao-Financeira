import { TransactionType } from "@agb-finance/shared";
import { PENDING_LABEL, SETTLED_LABEL } from "@/app/_constants/transactions";
import { Badge } from "./ui/badge";

interface StatusBadgeProps {
  type: TransactionType;
  isSettled: boolean;
}

const StatusBadge = ({ type, isSettled }: StatusBadgeProps) => {
  if (type !== TransactionType.EXPENSE) return null;
  return (
    <Badge
      variant="outline"
      className={`pointer-events-none whitespace-nowrap ${isSettled ? "text-primary" : "text-amber-400"}`}
    >
      {isSettled ? SETTLED_LABEL : PENDING_LABEL}
    </Badge>
  );
};

export default StatusBadge;
