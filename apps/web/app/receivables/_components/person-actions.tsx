"use client";

import {
  removeReceivablePerson,
  undoReceivableDeposit,
  unmarkPersonAsPaid,
} from "@/app/_actions/receivables";
import ConfirmButton from "@/app/_components/confirm-button";
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import type { Receivable, ReceivablePerson } from "@agb-finance/shared";
import { Undo2Icon, UserMinusIcon } from "lucide-react";
import PayPersonButton from "./pay-person-button";

const listFormat = new Intl.ListFormat("pt-BR");

interface PersonActionsProps {
  receivable: Receivable;
  person: ReceivablePerson;
}

const PersonActions = ({
  receivable: { id, people },
  person,
}: PersonActionsProps) => {
  const { name, amount, paidOn, depositId } = person;

  if (depositId) {
    const others = people.filter(
      (other) => other.depositId === depositId && other.id !== person.id,
    );
    return (
      <ConfirmButton
        icon={Undo2Icon}
        label={`Desfazer depósito de ${name}`}
        title="Desfazer este depósito?"
        description={
          others.length > 0
            ? `O depósito único de ${listFormat.format([person, ...others].map((item) => item.name))} será removido, e o valor sai do saldo real. Todos voltam para "pago".`
            : `O valor sai do saldo real, e ${name} volta para "pago".`
        }
        confirmLabel="Desfazer depósito"
        onConfirm={() =>
          runAction(() => undoReceivableDeposit(id, depositId), {
            success: "Depósito desfeito com sucesso.",
            error: "Ocorreu um erro ao desfazer o depósito.",
          })
        }
      />
    );
  }
  if (paidOn) {
    return (
      <ConfirmButton
        icon={Undo2Icon}
        label={`Desmarcar pagamento de ${name}`}
        title={`Desmarcar o pagamento de ${name}?`}
        description="A pessoa volta para pendente. O saldo real não muda."
        confirmLabel="Desmarcar"
        onConfirm={() =>
          runAction(() => unmarkPersonAsPaid(id, person.id), {
            success: "Pagamento desmarcado com sucesso.",
            error: "Ocorreu um erro ao desmarcar o pagamento.",
          })
        }
      />
    );
  }
  return (
    <div className="flex items-center gap-1">
      {people.length > 1 && (
        <ConfirmButton
          icon={UserMinusIcon}
          label={`Remover ${name}`}
          title={`Remover ${name} da conta?`}
          description={`Os ${formatCurrency(amount)} voltam para a sua parte. Os valores das outras pessoas não mudam.`}
          confirmLabel="Remover"
          onConfirm={() =>
            runAction(() => removeReceivablePerson(id, person.id), {
              success: "Pessoa removida com sucesso.",
              error: "Ocorreu um erro ao remover a pessoa.",
            })
          }
        />
      )}
      <PayPersonButton receivableId={id} person={person} />
    </div>
  );
};

export default PersonActions;
