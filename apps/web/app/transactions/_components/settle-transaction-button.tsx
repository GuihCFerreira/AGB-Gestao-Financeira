"use client";

import { settleTransaction } from "@/app/_actions/transactions";
import { Button } from "@/app/_components/ui/button";
import { CheckIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

interface SettleTransactionButtonProps {
  id: string;
  name: string;
}

const LABEL = "Marcar como pago";

const SettleTransactionButton = ({
  id,
  name,
}: SettleTransactionButtonProps) => {
  const [isPending, startTransition] = useTransition();

  const handleClick = () =>
    startTransition(async () => {
      try {
        await settleTransaction(id);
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
      aria-label={`${LABEL}: ${name}`}
      title={LABEL}
      disabled={isPending}
      onClick={handleClick}
    >
      <CheckIcon />
    </Button>
  );
};

export default SettleTransactionButton;
