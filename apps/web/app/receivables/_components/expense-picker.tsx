import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { formatCurrency } from "@/app/_utils/currency";
import { formatDate, type ReceivableExpense } from "@agb-finance/shared";
import { useState } from "react";

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const Expense = ({ name, date, amount, installments }: ReceivableExpense) => (
  <span className="flex w-full items-center justify-between gap-3 text-left text-sm">
    <span className="min-w-0">
      <span className="block truncate font-bold">{name}</span>
      <span className="text-muted-foreground block font-normal">
        {formatDate(date)}
        {installments > 1 && ` · ${installments} parcelas`}
      </span>
    </span>
    <span className="shrink-0">{formatCurrency(amount)}</span>
  </span>
);

interface ExpensePickerProps {
  expenses: ReceivableExpense[];
  selected: ReceivableExpense | undefined;
  onSelect: (expense: ReceivableExpense | null) => void;
}

/** Escolha da despesa vinculada, com busca pelo nome. */
const ExpensePicker = ({
  expenses,
  selected,
  onSelect,
}: ExpensePickerProps) => {
  const [search, setSearch] = useState("");

  if (selected) {
    return (
      <div className="flex items-center gap-3 rounded-md border p-3">
        <Expense {...selected} />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onSelect(null)}
        >
          Trocar
        </Button>
      </div>
    );
  }

  const matches = expenses.filter(({ name }) =>
    normalize(name).includes(normalize(search.trim())),
  );
  return (
    <div className="space-y-2">
      <Input
        type="search"
        placeholder="Buscar despesa..."
        aria-label="Buscar despesa"
        value={search}
        onChange={({ target }) => setSearch(target.value)}
      />
      <ul className="max-h-48 divide-y overflow-y-auto rounded-md border">
        {matches.map((expense) => (
          <li key={expense.id}>
            <button
              type="button"
              className="hover:bg-muted focus-visible:bg-muted w-full px-3 py-2 outline-none"
              onClick={() => onSelect(expense)}
            >
              <Expense {...expense} />
            </button>
          </li>
        ))}
        {matches.length === 0 && (
          <li className="text-muted-foreground p-4 text-center text-sm">
            Nenhuma despesa disponível.
          </li>
        )}
      </ul>
    </div>
  );
};

export default ExpensePicker;
