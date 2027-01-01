"use client";

import { undoInvoicePayment } from "@/app/_actions/credit-cards";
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
import { formatCurrency } from "@/app/_utils/currency";
import {
  formatDate,
  type InvoicePayment,
  startOfDay,
} from "@agb-finance/shared";
import { Undo2Icon } from "lucide-react";
import { toast } from "sonner";

interface UndoPaymentButtonProps {
  creditCardId: string;
  month: string;
  payment: InvoicePayment;
}

const UndoPaymentButton = ({
  creditCardId,
  month,
  payment: { id, amount, date },
}: UndoPaymentButtonProps) => {
  const description = `${formatCurrency(amount)} em ${formatDate(startOfDay(date))}`;

  const handleConfirmClick = async () => {
    try {
      await undoInvoicePayment(creditCardId, month, id);
      toast.success("Pagamento desfeito com sucesso.");
    } catch (error) {
      console.error(error);
      toast.error("Ocorreu um erro ao desfazer o pagamento.");
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={`Desfazer pagamento de ${description}`}
        >
          <Undo2Icon />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desfazer este pagamento?</AlertDialogTitle>
          <AlertDialogDescription>
            O pagamento de {description} será removido. O valor volta para o
            saldo real e fica em aberto na fatura.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirmClick}>
            Desfazer pagamento
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default UndoPaymentButton;
