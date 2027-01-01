"use client";

import { settleTransaction } from "@/app/_actions/transactions";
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
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import { type DashboardEntry, formatDate } from "@agb-finance/shared";
import type { ReactNode } from "react";

interface SettleEntryButtonProps {
  entry: DashboardEntry;
  children: ReactNode;
}

/** Despesa a pagar da home. Ao clicar, pede para confirmar o pagamento. */
const SettleEntryButton = ({
  entry: { id, name, amount, date },
  children,
}: SettleEntryButtonProps) => {
  const handleConfirm = () =>
    runAction(
      async () => {
        await settleTransaction(id);
        return {};
      },
      {
        success: "Pagamento confirmado com sucesso.",
        error: "Ocorreu um erro ao confirmar o pagamento.",
      },
    );

  return (
    <AlertDialog>
      <AlertDialogTrigger
        title="Confirmar pagamento"
        className="focus-visible:ring-ring block w-full rounded-lg text-left outline-none hover:opacity-80 focus-visible:ring-2"
      >
        {children}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">
            Confirmar o pagamento de {name}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            A despesa de {formatCurrency(amount)}, de {formatDate(date)}, sai do
            saldo real. Não é possível desfazer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm}>
            Confirmar pagamento
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default SettleEntryButton;
