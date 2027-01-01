"use client";

import { choosePiggyBankPlan } from "@/app/_actions/piggy-banks";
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
import { runAction } from "@/app/_utils/run-action";
import {
  formatDate,
  PIGGY_BANK_PLAN_MODEL_LABELS,
  type PiggyBankPlan,
  startOfDay,
} from "@agb-finance/shared";
import { useTransition } from "react";

interface ChoosePlanButtonProps {
  piggyBankId: string;
  plan: PiggyBankPlan;
  disabled: boolean;
}

const ChoosePlanButton = ({
  piggyBankId,
  plan,
  disabled,
}: ChoosePlanButtonProps) => {
  const [isPending, startTransition] = useTransition();
  const label = PIGGY_BANK_PLAN_MODEL_LABELS[plan.model];

  const handleConfirm = () =>
    startTransition(async () => {
      await runAction(() => choosePiggyBankPlan(piggyBankId, plan.id), {
        success: "Plano escolhido com sucesso!",
        error: "Erro ao escolher o plano.",
      });
    });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          className="w-full"
          disabled={disabled || isPending}
          aria-label={`Escolher o plano ${label}`}
        >
          Escolher este plano
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Escolher o plano {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            A data final do cofrinho passa a ser{" "}
            {formatDate(startOfDay(plan.endDate))}. Um plano não pode ser
            editado: para mudar a meta, a data ou os valores, é preciso
            excluí-lo e gerar outro.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm}>
            Escolher plano
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default ChoosePlanButton;
