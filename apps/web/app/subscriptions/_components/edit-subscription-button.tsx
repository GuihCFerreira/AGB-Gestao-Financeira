import { Button } from "@/app/_components/ui/button";
import type { Subscription } from "@finance-ai/shared";
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import UpsertSubscriptionDialog from "./upsert-subscription-dialog";

interface EditSubscriptionButtonProps {
  subscription: Subscription;
}

const EditSubscriptionButton = ({
  subscription,
}: EditSubscriptionButtonProps) => {
  const [dialogIsOpen, setDialogIsOpen] = useState(false);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        aria-label={`Editar ${subscription.name}`}
        onClick={() => setDialogIsOpen(true)}
      >
        <PencilIcon />
      </Button>
      <UpsertSubscriptionDialog
        isOpen={dialogIsOpen}
        setIsOpen={setDialogIsOpen}
        subscription={subscription}
      />
    </>
  );
};

export default EditSubscriptionButton;
