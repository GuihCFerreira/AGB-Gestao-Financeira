"use client";

import { Button } from "@/app/_components/ui/button";
import { RepeatIcon } from "lucide-react";
import { useState } from "react";
import UpsertSubscriptionDialog from "./upsert-subscription-dialog";

const AddSubscriptionButton = () => {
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
      />
    </>
  );
};

export default AddSubscriptionButton;
