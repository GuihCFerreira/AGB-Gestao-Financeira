import type { CreditCard } from "@agb-finance/shared";
import type { Control, FieldPath, FieldValues } from "react-hook-form";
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

interface CreditCardFieldProps<Values extends FieldValues> {
  control: Control<Values>;
  creditCards: CreditCard[];
  disabled?: boolean;
}

/** Escolha do cartão, para formulários com o campo `creditCardId`. */
export const CreditCardField = <
  Values extends FieldValues & { creditCardId: string | null },
>({
  control,
  creditCards,
  disabled,
}: CreditCardFieldProps<Values>) => (
  <FormField
    control={control}
    name={"creditCardId" as FieldPath<Values>}
    render={({ field }) => (
      <FormItem>
        <FormLabel>Cartão</FormLabel>
        <Select
          onValueChange={field.onChange}
          defaultValue={field.value ?? undefined}
          disabled={disabled}
        >
          <FormControl>
            <SelectTrigger>
              <SelectValue placeholder="Selecione o cartão..." />
            </SelectTrigger>
          </FormControl>
          <SelectContent>
            {creditCards.map(({ id, name }) => (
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
