"use client";

import { deletePiggyBankPlan } from "@/app/_actions/piggy-banks";
import ConfirmButton from "@/app/_components/confirm-button";
import { runAction } from "@/app/_utils/run-action";
import { TrashIcon } from "lucide-react";

const DeletePlanButton = ({ piggyBankId }: { piggyBankId: string }) => (
  <ConfirmButton
    icon={TrashIcon}
    label="Excluir plano mensal"
    title="Excluir o plano mensal?"
    description="Os depósitos do cofrinho não são apagados, e um novo plano já conta com eles. Essa ação não pode ser desfeita."
    confirmLabel="Excluir plano"
    onConfirm={() =>
      runAction(() => deletePiggyBankPlan(piggyBankId), {
        success: "Plano excluído com sucesso!",
        error: "Erro ao excluir o plano.",
      })
    }
  />
);

export default DeletePlanButton;
