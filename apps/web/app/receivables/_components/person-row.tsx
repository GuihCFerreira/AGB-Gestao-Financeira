import { Badge } from "@/app/_components/ui/badge";
import { formatCurrency } from "@/app/_utils/currency";
import {
  formatDate,
  type Receivable,
  type ReceivablePerson,
  startOfDay,
} from "@agb-finance/shared";
import PersonActions from "./person-actions";

const getPersonStatus = ({ paidOn, depositId }: ReceivablePerson) => {
  if (!paidOn) return { label: "Pendente", className: "text-amber-400" };
  return depositId
    ? { label: "Lançado", className: "text-primary" }
    : { label: "Pago, a lançar", className: "text-sky-400" };
};

interface PersonRowProps {
  receivable: Receivable;
  person: ReceivablePerson;
}

const PersonRow = ({ receivable, person }: PersonRowProps) => {
  const { name, amount, paidOn } = person;
  const status = getPersonStatus(person);

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
      <div className="min-w-0 space-y-1">
        <p className="break-words font-bold">{name}</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge
            variant="outline"
            className={`pointer-events-none whitespace-nowrap ${status.className}`}
          >
            {status.label}
          </Badge>
          {paidOn && (
            <span className="text-muted-foreground">
              Pagou em {formatDate(startOfDay(paidOn))}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3 max-sm:w-full max-sm:justify-between">
        <p className="font-bold">{formatCurrency(amount)}</p>
        <PersonActions receivable={receivable} person={person} />
      </div>
    </li>
  );
};

export default PersonRow;
