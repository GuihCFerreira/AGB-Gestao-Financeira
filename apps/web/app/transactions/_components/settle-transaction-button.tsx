"use client";

import { settleTransaction } from "@/app/_actions/transactions";
import { Button } from "@/app/_components/ui/button";
import { SETTLED_LABELS } from "@/app/_constants/transactions";
import type { Transaction } from "@finance-ai/shared";
import { CheckIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

interface SettleTransactionButtonProps {
  transaction: Transaction;
}

const SettleTransactionButton = ({
  transaction,
}: SettleTransactionButtonProps) => {
  const [isPending, startTransition] = useTransition();
  const label = `Marcar como ${SETTLED_LABELS[transaction.type].toLowerCase()}`;

  const handleClick = () =>
    startTransition(async () => {
      try {
        await settleTransaction(transaction.id);
        toast.success("Saldo atualizado com sucesso.");
      } catch (error) {
        console.error(error);
        toast.error("Ocorreu um erro ao atualizar a transação.");
      }
    });

  return (
    <Button
      variant="ghost"
      size="icon"
      className="text-muted-foreground"
      aria-label={`${label}: ${transaction.name}`}
      title={label}
      disabled={isPending}
      onClick={handleClick}
    >
      <CheckIcon />
    </Button>
  );
};

export default SettleTransactionButton;
