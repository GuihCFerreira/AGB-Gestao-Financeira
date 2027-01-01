"use client";

import { Button } from "@/app/_components/ui/button";
import type { CreditCard } from "@agb-finance/shared";
import { RepeatIcon } from "lucide-react";
import { useState } from "react";
import UpsertSubscriptionDialog from "./upsert-subscription-dialog";

interface AddSubscriptionButtonProps {
  creditCards: CreditCard[];
}

const AddSubscriptionButton = ({ creditCards }: AddSubscriptionButtonProps) => {
  const [dialogIsOpen, setDialogIsOpen] = useState(false);

  return (
    <>
      <Button
        className="rounded-full font-bold"
        onClick={() => setDialogIsOpen(true)}
      >
        Adicionar assinatura
        <RepeatIcon />
      </Button>
      <UpsertSubscriptionDialog
        isOpen={dialogIsOpen}
        setIsOpen={setDialogIsOpen}
        creditCards={creditCards}
      />
    </>
  );
};

export default AddSubscriptionButton;
