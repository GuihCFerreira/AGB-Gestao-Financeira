"use client";

import { Button } from "@/app/_components/ui/button";
import type { ReceivableExpense } from "@agb-finance/shared";
import { HandCoinsIcon } from "lucide-react";
import { useState } from "react";
import UpsertReceivableDialog from "./upsert-receivable-dialog";

interface AddReceivableButtonProps {
  expenses: ReceivableExpense[];
}

const AddReceivableButton = ({ expenses }: AddReceivableButtonProps) => {
  const [dialogIsOpen, setDialogIsOpen] = useState(false);

  return (
    <>
      <Button
        className="rounded-full font-bold"
        onClick={() => setDialogIsOpen(true)}
      >
        Adicionar conta
        <HandCoinsIcon />
      </Button>
      <UpsertReceivableDialog
        isOpen={dialogIsOpen}
        setIsOpen={setDialogIsOpen}
        expenses={expenses}
      />
    </>
  );
};

export default AddReceivableButton;
