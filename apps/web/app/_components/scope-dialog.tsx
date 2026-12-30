import { useTransition } from "react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

export interface ScopeOption<Scope extends string> {
  scope: Scope;
  label: string;
  /** Com um motivo, a opção fica desabilitada e ele aparece no diálogo. */
  disabledReason?: string;
}

interface ScopeDialogProps<Scope extends string> {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  title: string;
  description: string;
  options: ScopeOption<Scope>[];
  onSelect: (scope: Scope) => Promise<void>;
}

/** Pergunta quais lançamentos uma edição ou exclusão atinge. */
const ScopeDialog = <Scope extends string>({
  isOpen,
  setIsOpen,
  title,
  description,
  options,
  onSelect,
}: ScopeDialogProps<Scope>) => {
  const [isPending, startTransition] = useTransition();
  const reasons = new Set(
    options.flatMap(({ disabledReason }) => disabledReason ?? []),
  );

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
              className="h-auto min-h-10 whitespace-normal"
              disabled={isPending || Boolean(disabledReason)}
              onClick={() => startTransition(() => onSelect(scope))}
            >
              {label}
            </Button>
          ))}
        </div>
        {[...reasons].map((reason) => (
          <p key={reason} className="text-muted-foreground text-sm">
            {reason}
          </p>
        ))}
      </DialogContent>
    </Dialog>
  );
};

export default ScopeDialog;
