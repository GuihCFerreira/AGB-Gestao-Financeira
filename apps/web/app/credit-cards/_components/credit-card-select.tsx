"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/_components/ui/select";
import type { CreditCard } from "@agb-finance/shared";
import { useRouter } from "next/navigation";

interface CreditCardSelectProps {
  creditCards: CreditCard[];
  selectedId: string;
}

const CreditCardSelect = ({
  creditCards,
  selectedId,
}: CreditCardSelectProps) => {
  const { push } = useRouter();
  // A API ordena pelo último acesso, o que mudaria a lista a cada escolha.
  const options = creditCards.toSorted((a, b) => a.name.localeCompare(b.name));

  return (
    <Select
      value={selectedId}
      onValueChange={(id) => push(`/credit-cards?card=${id}`)}
    >
      <SelectTrigger
        aria-label="Cartão"
        className="rounded-full max-sm:basis-full sm:w-[220px]"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(({ id, name }) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export default CreditCardSelect;
