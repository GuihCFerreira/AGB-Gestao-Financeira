"use client";

import { deletePiggyBankPlan } from "@/app/_actions/piggy-banks";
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
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

/** Exclui o plano e já abre o formulário para gerar outro. */
const RedoPlanButton = ({ piggyBankId }: { piggyBankId: string }) => {
  const { replace } = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const handleConfirm = () =>
    startTransition(async () => {
      const isDeleted = await runAction(
        () => deletePiggyBankPlan(piggyBankId),
        {
          success: "Plano excluído. Gere o novo.",
          error: "Erro ao refazer o plano.",
        },
      );
      if (isDeleted) replace(`${pathname}?plan=new`, { scroll: false });
    });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button className="rounded-full font-bold" disabled={isPending}>
          Refazer plano
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Refazer o plano mensal?</AlertDialogTitle>
          <AlertDialogDescription>
            O plano atual é excluído, e você gera outro só com o que falta para
            a meta. Os depósitos não são apagados.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm}>
            Refazer plano
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default RedoPlanButton;
