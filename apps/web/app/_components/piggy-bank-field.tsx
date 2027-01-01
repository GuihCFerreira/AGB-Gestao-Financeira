import type { TransactionForm } from "@agb-finance/shared";
import type { Control } from "react-hook-form";
import { usePiggyBanks } from "./piggy-banks-provider";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

const NONE = "NONE";

interface PiggyBankFieldProps {
  control: Control<TransactionForm>;
  /** Cofrinho em que o investimento já está, que pode estar arquivado. */
  currentId?: string | null;
  onChange: (piggyBankId: string | null) => void;
}

/** Escolha opcional do cofrinho de um investimento. */
export const PiggyBankField = ({
  control,
  currentId,
  onChange,
}: PiggyBankFieldProps) => {
  const options = usePiggyBanks().filter(
    ({ id, isArchived }) => !isArchived || id === currentId,
  );
  return (
    <FormField
      control={control}
      name="piggyBankId"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Cofrinho (opcional)</FormLabel>
          <Select
            onValueChange={(value) => onChange(value === NONE ? null : value)}
            value={field.value ?? NONE}
          >
            <FormControl>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value={NONE}>Sem cofrinho</SelectItem>
              {options.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
