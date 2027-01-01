"use client";

import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/_components/ui/dialog";
import type { CreditCard } from "@agb-finance/shared";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import CreditCardForm from "./credit-card-form";

interface CreditCardDialogProps {
  /** Sem ele, o diálogo cria um novo cartão. */
  creditCard?: CreditCard;
}

const CreditCardDialog = ({ creditCard }: CreditCardDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {creditCard ? (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label={`Editar ${creditCard.name}`}
          >
            <PencilIcon />
          </Button>
        ) : (
          <Button variant="outline" className="rounded-full font-bold">
            Novo cartão
            <PlusIcon />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{creditCard ? "Atualizar" : "Criar"} cartão</DialogTitle>
          <DialogDescription>Insira as informações abaixo</DialogDescription>
        </DialogHeader>
        <CreditCardForm
          creditCard={creditCard}
          onSaved={() => setIsOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
};

export default CreditCardDialog;
