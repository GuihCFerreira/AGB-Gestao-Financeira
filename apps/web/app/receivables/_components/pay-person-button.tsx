"use client";

import { markPersonAsPaid } from "@/app/_actions/receivables";
import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/_components/ui/dialog";
import { Input } from "@/app/_components/ui/input";
import { Label } from "@/app/_components/ui/label";
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import {
  getToday,
  receivablePaymentSchema,
  type ReceivablePerson,
} from "@agb-finance/shared";
import { CheckIcon } from "lucide-react";
import { useState, useTransition } from "react";

interface PayPersonButtonProps {
  receivableId: string;
  person: ReceivablePerson;
}

const PayPersonButton = ({
  receivableId,
  person: { id, name, amount },
}: PayPersonButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [date, setDate] = useState(getToday);
  const [isPending, startTransition] = useTransition();
  const dateError =
    receivablePaymentSchema.shape.date.safeParse(date).error?.issues[0]
      ?.message;
  const dateId = `payment-date-${id}`;

  const handleOpenChange = (open: boolean) => {
    if (open) setDate(getToday());
    setIsOpen(open);
  };

  const pay = (deposit: boolean) =>
    startTransition(async () => {
      const isSaved = await runAction(
        () => markPersonAsPaid(receivableId, id, { date, deposit }),
        {
          success: deposit
            ? "Pagamento lançado no saldo real."
            : "Pagamento marcado. Falta lançar no saldo real.",
          error: "Ocorreu um erro ao marcar o pagamento.",
        },
      );
      if (isSaved) setIsOpen(false);
    });

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Marcar ${name} como pago`}
        >
          <CheckIcon />
          Marcar como pago
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {name} pagou {formatCurrency(amount)}?
          </DialogTitle>
          <DialogDescription>
            Lançar agora cria um depósito só desta pessoa. Se deixar para
            depois, o saldo real não muda.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={dateId}>Data do pagamento</Label>
          <Input
            id={dateId}
            type="date"
            className="[color-scheme:dark]"
            max={getToday()}
            value={date}
            onChange={({ target }) => setDate(target.value)}
          />
          {dateError && (
            <p className="text-sm font-medium text-red-500">{dateError}</p>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={isPending || Boolean(dateError)}
            onClick={() => pay(false)}
          >
            Deixar para depois
          </Button>
          <Button
            disabled={isPending || Boolean(dateError)}
            onClick={() => pay(true)}
          >
            Lançar agora
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PayPersonButton;
