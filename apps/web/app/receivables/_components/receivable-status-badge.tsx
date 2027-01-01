import { Badge } from "@/app/_components/ui/badge";
import { ReceivableStatus } from "@agb-finance/shared";

const STATUS_BADGES = {
  [ReceivableStatus.OPEN]: { label: "Aberta", className: "text-red-500" },
  [ReceivableStatus.PARTIAL]: { label: "Parcial", className: "text-amber-400" },
  [ReceivableStatus.RECEIVED]: {
    label: "Recebida, a lançar",
    className: "text-sky-400",
  },
  [ReceivableStatus.SETTLED]: { label: "Quitada", className: "text-primary" },
};

interface ReceivableStatusBadgeProps {
  status: ReceivableStatus;
}

const ReceivableStatusBadge = ({ status }: ReceivableStatusBadgeProps) => {
  const { label, className } = STATUS_BADGES[status];
  return (
    <Badge
      variant="outline"
      className={`pointer-events-none whitespace-nowrap ${className}`}
    >
      {label}
    </Badge>
  );
};

export default ReceivableStatusBadge;
