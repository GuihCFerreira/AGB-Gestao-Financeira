"use client";

import { depositReceivable } from "@/app/_actions/receivables";
import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/_components/ui/dialog";
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import { type Receivable, ReceivableDepositMode } from "@agb-finance/shared";
import { WalletIcon } from "lucide-react";
import { useState, useTransition } from "react";

interface DepositButtonProps {
  receivable: Receivable;
}

const DepositButton = ({
  receivable: { id, people, toDepositTotal },
}: DepositButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const count = people.filter(
    ({ paidOn, depositId }) => paidOn && !depositId,
  ).length;
  // Todos pagaram e nada foi lançado.
  const suggestsSingle = count === people.length && count > 1;

  const deposit = (mode: ReceivableDepositMode) =>
    startTransition(async () => {
      const isSaved = await runAction(() => depositReceivable(id, mode), {
        success: "Valores lançados no saldo real.",
        error: "Ocorreu um erro ao lançar os valores.",
      });
      if (isSaved) setIsOpen(false);
    });

  return (
    <div className="flex shrink-0 flex-col gap-2 sm:items-end">
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogTrigger asChild>
          <Button className="rounded-full font-bold">
            Lançar {formatCurrency(toDepositTotal)}
            <WalletIcon />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Lançar {formatCurrency(toDepositTotal)} no saldo real?
            </DialogTitle>
            <DialogDescription>
              {count > 1
                ? `São ${count} pagamentos ainda não lançados.${suggestsSingle ? " Como todos já pagaram, sugerimos o depósito único." : ""}`
                : "É o único pagamento ainda não lançado."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Button
              variant={count === 1 || suggestsSingle ? "default" : "outline"}
              disabled={isPending}
              onClick={() => deposit(ReceivableDepositMode.SINGLE)}
            >
              {count > 1 ? "Um depósito único" : "Lançar depósito"}
            </Button>
            {count > 1 && (
              <Button
                variant="outline"
                disabled={isPending}
                onClick={() => deposit(ReceivableDepositMode.PER_PERSON)}
              >
                Um depósito por pessoa
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {suggestsSingle && (
        <p className="text-muted-foreground text-sm">
          Todos já pagaram. Você pode lançar tudo em um depósito único.
        </p>
      )}
    </div>
  );
};

export default DepositButton;
