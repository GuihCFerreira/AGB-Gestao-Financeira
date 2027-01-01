"use client";

import { deleteReceivable } from "@/app/_actions/receivables";
import ConfirmButton from "@/app/_components/confirm-button";
import { Button } from "@/app/_components/ui/button";
import { runAction } from "@/app/_utils/run-action";
import type { Receivable, ReceivableExpense } from "@agb-finance/shared";
import { PencilIcon, TrashIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import UpsertReceivableDialog from "./upsert-receivable-dialog";

interface ReceivableActionsProps {
  receivable: Receivable;
  expenses: ReceivableExpense[];
}

const ReceivableActions = ({
  receivable,
  expenses,
}: ReceivableActionsProps) => {
  const { id, name } = receivable;
  const { replace } = useRouter();
  const [editIsOpen, setEditIsOpen] = useState(false);

  const handleDelete = async () => {
    const isDeleted = await runAction(() => deleteReceivable(id), {
      success: "Conta excluída com sucesso.",
      error: "Ocorreu um erro ao excluir a conta.",
    });
    if (isDeleted) replace("/receivables");
  };

  return (
    <div className="flex">
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        aria-label={`Editar ${name}`}
        onClick={() => setEditIsOpen(true)}
      >
        <PencilIcon />
      </Button>
      <ConfirmButton
        icon={TrashIcon}
        label={`Excluir ${name}`}
        title={`Excluir a conta ${name}?`}
        description="A divisão será apagada, e a despesa vinculada volta a contar inteira na categoria. Essa ação não pode ser desfeita."
        confirmLabel="Excluir conta"
        onConfirm={handleDelete}
      />
      <UpsertReceivableDialog
        isOpen={editIsOpen}
        setIsOpen={setEditIsOpen}
        receivable={receivable}
        expenses={expenses}
      />
    </div>
  );
};

export default ReceivableActions;
