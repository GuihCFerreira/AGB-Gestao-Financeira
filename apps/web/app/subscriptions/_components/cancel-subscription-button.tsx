import { cancelSubscription } from "@/app/_actions/subscriptions";
import { Button } from "@/app/_components/ui/button";
import {
  type CancelSubscription,
  type Subscription,
  SubscriptionScope,
} from "@agb-finance/shared";
import { BanIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import ScopeDialog from "@/app/_components/scope-dialog";
import {
  getCurrentBlockedReason,
  getCurrentMonthHint,
} from "./current-transaction";

interface CancelSubscriptionButtonProps {
  subscription: Subscription;
}

const CancelSubscriptionButton = ({
  subscription,
}: CancelSubscriptionButtonProps) => {
  const [dialogIsOpen, setDialogIsOpen] = useState(false);

  const handleScopeSelect = async (scope: CancelSubscription["scope"]) => {
    try {
      const { error } = await cancelSubscription(subscription.id, { scope });
      if (error) {
        toast.error(error);
        return;
      }
      setDialogIsOpen(false);
      toast.success("Assinatura cancelada com sucesso.");
    } catch (error) {
      console.error(error);
      toast.error("Ocorreu um erro ao cancelar a assinatura.");
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        aria-label={`Cancelar ${subscription.name}`}
        onClick={() => setDialogIsOpen(true)}
      >
        <BanIcon />
      </Button>
      <ScopeDialog
        isOpen={dialogIsOpen}
        setIsOpen={setDialogIsOpen}
        title={`Cancelar ${subscription.name} a partir de quando?`}
        description={`Cancelar a partir deste mês também remove o lançamento atual. Uma assinatura cancelada não pode ser reativada.${getCurrentMonthHint(subscription)}`}
        options={[
          {
            scope: SubscriptionScope.CURRENT_AND_NEXT,
            label: "A partir deste mês",
            disabledReason: getCurrentBlockedReason(subscription),
          },
          { scope: SubscriptionScope.NEXT, label: "Somente os próximos" },
        ]}
        onSelect={handleScopeSelect}
      />
    </>
  );
};

export default CancelSubscriptionButton;
