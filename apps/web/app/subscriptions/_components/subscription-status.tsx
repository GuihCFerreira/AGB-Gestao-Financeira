import { Badge } from "@/app/_components/ui/badge";
import type { Subscription } from "@agb-finance/shared";

interface SubscriptionStatusProps {
  subscription: Subscription;
}

const SubscriptionStatus = ({
  subscription: { canceledAt, isEnded },
}: SubscriptionStatusProps) =>
  canceledAt || isEnded ? (
    <Badge variant="outline" className="text-muted-foreground">
      {canceledAt ? "Cancelada" : "Encerrada"}
    </Badge>
  ) : (
    <Badge className="bg-muted text-primary hover:bg-muted">Ativa</Badge>
  );

export default SubscriptionStatus;
