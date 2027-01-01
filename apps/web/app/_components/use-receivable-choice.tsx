import {
  type ReceivableImpact,
  type ReceivableImpactOption,
  ReceivableUpdate,
} from "@agb-finance/shared";
import { useState } from "react";
import { formatCurrency } from "../_utils/currency";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";

interface ChoiceOptionProps {
  label: string;
  description: string;
  option: ReceivableImpactOption;
  previousMyShare: number;
  onSelect: () => void;
}

const ChoiceOption = ({
  label,
  description,
  option: { people, myShare, error },
  previousMyShare,
  onSelect,
}: ChoiceOptionProps) => {
  const changes = [
    ...people,
    {
      id: "me",
      name: "Minha parte",
      previousAmount: previousMyShare,
      amount: myShare,
    },
  ].filter(({ amount, previousAmount }) => amount !== previousAmount);

  return (
    <div className="space-y-3 rounded-md border p-4">
      <p className="text-muted-foreground text-sm">{error ?? description}</p>
      {!error && (
        <ul className="space-y-1 text-sm">
          {changes.map(({ id, name, previousAmount, amount }) => (
            <li key={id} className="flex flex-wrap justify-between gap-x-3">
              <span className="min-w-0 break-words">{name}</span>
              <span>
                <span className="text-muted-foreground">
                  {formatCurrency(previousAmount)} →
                </span>{" "}
                <span className="font-bold">{formatCurrency(amount)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={Boolean(error)}
        onClick={onSelect}
      >
        {label}
      </Button>
    </div>
  );
};

interface PendingChoice {
  impact: ReceivableImpact;
  resolve: (choice: ReceivableUpdate | null) => void;
}

/**
 * Salva uma mudança em uma despesa. Se ela afetar uma conta a receber, pergunta
 * se os valores devem ser recalculados ou mantidos e salva de novo com a
 * resposta. O diálogo devolvido precisa ser renderizado por quem usa.
 */
export const useReceivableChoice = () => {
  const [pending, setPending] = useState<PendingChoice | null>(null);

  const saveExpense = async (
    save: (choice?: ReceivableUpdate) => Promise<{
      error?: string;
      receivableImpact?: ReceivableImpact;
    }>,
  ): Promise<{ error?: string; isCanceled: boolean }> => {
    const { error, receivableImpact: impact } = await save();
    if (!impact) return { error, isCanceled: false };

    const choice = await new Promise<ReceivableUpdate | null>((resolve) =>
      setPending({ impact, resolve }),
    );
    setPending(null);
    if (!choice) return { isCanceled: true };
    return { error: (await save(choice)).error, isCanceled: false };
  };

  const impact = pending?.impact;
  const receivableDialog = (
    <AlertDialog
      open={Boolean(pending)}
      onOpenChange={(isOpen) => {
        if (!isOpen) pending?.resolve(null);
      }}
    >
      {impact && (
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Essa mudança afeta uma conta a receber
            </AlertDialogTitle>
            <AlertDialogDescription>
              A conta “{impact.name}” usa essa despesa, e o total dela vai de{" "}
              {formatCurrency(impact.previousTotal)} para{" "}
              {formatCurrency(impact.total)}. O que você quer fazer?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ChoiceOption
            label="Recalcular"
            description="Divide o novo total entre quem ainda não pagou."
            option={impact.recalculate}
            previousMyShare={impact.previousMyShare}
            onSelect={() => pending?.resolve(ReceivableUpdate.RECALCULATE)}
          />
          <ChoiceOption
            label="Deixar como está"
            description="Os outros continuam devendo o mesmo, e a diferença fica com você."
            option={impact.keep}
            previousMyShare={impact.previousMyShare}
            onSelect={() => pending?.resolve(ReceivableUpdate.KEEP)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Não salvar a mudança</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
  return { saveExpense, receivableDialog };
};
