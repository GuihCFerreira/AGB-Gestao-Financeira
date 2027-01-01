"use client";

import { Button } from "@/app/_components/ui/button";
import type { CreditCard } from "@agb-finance/shared";
import { ShoppingCartIcon } from "lucide-react";
import { useState } from "react";
import UpsertPurchaseDialog from "./upsert-purchase-dialog";

interface AddPurchaseButtonProps {
  creditCards: CreditCard[];
  creditCardId: string;
}

const AddPurchaseButton = (props: AddPurchaseButtonProps) => {
  const [dialogIsOpen, setDialogIsOpen] = useState(false);

  return (
    <>
      <Button
        className="rounded-full font-bold"
        onClick={() => setDialogIsOpen(true)}
      >
        Adicionar compra
        <ShoppingCartIcon />
      </Button>
      <UpsertPurchaseDialog
        isOpen={dialogIsOpen}
        setIsOpen={setDialogIsOpen}
        {...props}
      />
    </>
  );
};

export default AddPurchaseButton;
