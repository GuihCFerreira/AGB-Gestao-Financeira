"use client";

import { deleteCreditCard } from "@/app/_actions/credit-cards";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/app/_components/ui/alert-dialog";
import { Button } from "@/app/_components/ui/button";
import type { CreditCard } from "@agb-finance/shared";
import { TrashIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface DeleteCreditCardButtonProps {
  creditCard: CreditCard;
}

const DeleteCreditCardButton = ({
  creditCard: { id, name },
}: DeleteCreditCardButtonProps) => {
  const { replace } = useRouter();

  const handleConfirmClick = async () => {
    try {
      const { error } = await deleteCreditCard(id);
      if (error) {
        toast.error(error);
        return;
      }
      replace("/credit-cards");
      toast.success("Cartão excluído com sucesso.");
    } catch (error) {
      console.error(error);
      toast.error("Ocorreu um erro ao excluir o cartão.");
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={`Excluir ${name}`}
        >
          <TrashIcon />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir o cartão {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Ele não tem lançamentos. Essa ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirmClick}>
            Excluir cartão
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default DeleteCreditCardButton;
