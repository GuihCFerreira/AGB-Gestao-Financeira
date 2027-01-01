"use client";

import { moveInvestment } from "@/app/_actions/piggy-banks";
import { usePiggyBanks } from "@/app/_components/piggy-banks-provider";
import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/_components/ui/dialog";
import { Label } from "@/app/_components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/_components/ui/select";
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import type { Transaction } from "@agb-finance/shared";
import { PiggyBankIcon } from "lucide-react";
import { useId, useState, useTransition } from "react";

interface MoveInvestmentButtonProps {
  investment: Transaction;
}

const MoveInvestmentButton = ({
  investment: { id, name, amount },
}: MoveInvestmentButtonProps) => {
  const options = usePiggyBanks().filter(({ isArchived }) => !isArchived);
  const [isOpen, setIsOpen] = useState(false);
  const [piggyBankId, setPiggyBankId] = useState("");
  const [isPending, startTransition] = useTransition();
  const fieldId = useId();
  if (options.length === 0) return null;

  const move = () =>
    startTransition(async () => {
      const isMoved = await runAction(() => moveInvestment(id, piggyBankId), {
        success: "Investimento movido com sucesso!",
        error: "Erro ao mover o investimento.",
      });
      if (isMoved) setIsOpen(false);
    });

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Mover ${name}`}>
          <PiggyBankIcon />
          Mover
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mover para um cofrinho</DialogTitle>
          <DialogDescription>
            {name}, {formatCurrency(amount)}. O valor e a data não mudam.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={fieldId}>Cofrinho</Label>
          <Select value={piggyBankId} onValueChange={setPiggyBankId}>
            <SelectTrigger id={fieldId}>
              <SelectValue placeholder="Selecione o cofrinho..." />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter className="flex-row justify-end max-sm:[&>button]:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={!piggyBankId || isPending} onClick={move}>
            Mover
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default MoveInvestmentButton;
