import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/app/_components/ui/dialog";
import { type Subscription, SubscriptionScope } from "@finance-ai/shared";
import { useTransition } from "react";

interface ScopeDialogProps<Scope extends SubscriptionScope> {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  title: string;
  description: string;
  options: { scope: Scope; label: string; disabledReason?: string }[];
  currentTransaction: Subscription["currentTransaction"];
  onSelect: (scope: Scope) => Promise<void>;
}

/** Por que o mês atual não pode ser alterado, se for o caso. */
const getBlockedReason = (
  currentTransaction: Subscription["currentTransaction"],
) => {
  if (!currentTransaction) {
    return "Não há lançamento neste mês, então só os próximos podem mudar.";
  }
  if (currentTransaction.isLocked) {
    return "O lançamento deste mês já foi pago ou está em uma fatura fechada, então só os próximos podem mudar.";
  }
};

/** Pergunta a partir de que mês uma edição ou um cancelamento vale. */
const ScopeDialog = <Scope extends SubscriptionScope>({
  isOpen,
  setIsOpen,
  title,
  description,
  options,
  currentTransaction,
  onSelect,
}: ScopeDialogProps<Scope>) => {
  const [isPending, startTransition] = useTransition();
  const blockedReason = getBlockedReason(currentTransaction);
  // O bloqueio do mês atual já explica todas as opções desabilitadas.
  const reasons = blockedReason
    ? [blockedReason]
    : options.flatMap(({ disabledReason }) => disabledReason ?? []);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          {options.map(({ scope, label, disabledReason }) => (
            <Button
              key={scope}
              variant="outline"
              disabled={
                isPending ||
                Boolean(disabledReason) ||
                (Boolean(blockedReason) && scope !== SubscriptionScope.NEXT)
              }
              onClick={() => startTransition(() => onSelect(scope))}
            >
              {label}
            </Button>
          ))}
        </div>
        {reasons.map((reason) => (
          <p key={reason} className="text-muted-foreground text-sm">
            {reason}
          </p>
        ))}
      </DialogContent>
    </Dialog>
  );
};

export default ScopeDialog;
