import type { CreditCard, Subscription } from "@agb-finance/shared";
import CancelSubscriptionButton from "./cancel-subscription-button";
import EditSubscriptionButton from "./edit-subscription-button";

interface SubscriptionActionsProps {
  subscription: Subscription;
  creditCards: CreditCard[];
}

const SubscriptionActions = ({
  subscription,
  creditCards,
}: SubscriptionActionsProps) =>
  !subscription.canceledAt && (
    <div className="flex gap-1">
      <EditSubscriptionButton
        subscription={subscription}
        creditCards={creditCards}
      />
      {!subscription.isEnded && (
        <CancelSubscriptionButton subscription={subscription} />
      )}
    </div>
  );

export default SubscriptionActions;
