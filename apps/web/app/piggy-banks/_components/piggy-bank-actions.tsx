"use client";

import {
  deletePiggyBank,
  setPiggyBankArchived,
} from "@/app/_actions/piggy-banks";
import ConfirmButton from "@/app/_components/confirm-button";
import { Button } from "@/app/_components/ui/button";
import { runAction } from "@/app/_utils/run-action";
import type { PiggyBank } from "@agb-finance/shared";
import { ArchiveIcon, ArchiveRestoreIcon, TrashIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import UpsertPiggyBankButton from "./upsert-piggy-bank-button";

const PiggyBankActions = ({ piggyBank }: { piggyBank: PiggyBank }) => {
  const { id, name, isArchived, withdrawnTotal } = piggyBank;
  const { replace } = useRouter();
  const [isPending, startTransition] = useTransition();

  const setArchived = (archived: boolean) =>
    runAction(() => setPiggyBankArchived(id, archived), {
      success: `Cofrinho ${archived ? "arquivado" : "desarquivado"} com sucesso!`,
      error: `Erro ao ${archived ? "arquivar" : "desarquivar"} o cofrinho.`,
    });

  const handleDelete = async () => {
    const isDeleted = await runAction(() => deletePiggyBank(id), {
      success: "Cofrinho excluído com sucesso!",
      error: "Erro ao excluir o cofrinho.",
    });
    if (isDeleted) replace("/piggy-banks");
  };

  return (
    <div className="flex">
      <UpsertPiggyBankButton piggyBank={piggyBank} />
      {isArchived ? (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={`Desarquivar ${name}`}
          title={`Desarquivar ${name}`}
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              await setArchived(false);
            })
          }
        >
          <ArchiveRestoreIcon />
        </Button>
      ) : (
        <ConfirmButton
          icon={ArchiveIcon}
          label={`Arquivar ${name}`}
          title={`Arquivar o cofrinho ${name}?`}
          description="Ele sai da lista principal e não recebe depósitos nem saques até ser desarquivado. O dinheiro continua contando no total guardado."
          confirmLabel="Arquivar cofrinho"
          onConfirm={() => setArchived(true)}
        />
      )}
      {withdrawnTotal === 0 && (
        <ConfirmButton
          icon={TrashIcon}
          label={`Excluir ${name}`}
          title={`Excluir o cofrinho ${name}?`}
          description="Os investimentos dele não são apagados e passam para sem cofrinho. Essa ação não pode ser desfeita."
          confirmLabel="Excluir cofrinho"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
};

export default PiggyBankActions;
