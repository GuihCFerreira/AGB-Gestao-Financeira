import type { TransactionType } from "@agb-finance/shared";
import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { useCategoryOptions } from "./categories-provider";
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

interface CategoryFieldProps<Values extends FieldValues> {
  control: Control<Values>;
  /** Tipo do lançamento, que define as categorias que valem para ele. */
  type: TransactionType;
}

/** Escolha da categoria, para formulários com o campo `categoryId`. */
export const CategoryField = <
  Values extends FieldValues & { categoryId: string },
>({
  control,
  type,
}: CategoryFieldProps<Values>) => {
  const options = useCategoryOptions(type);
  return (
    <FormField
      control={control}
      name={"categoryId" as FieldPath<Values>}
      render={({ field }) => (
        <FormItem>
          <FormLabel>Categoria</FormLabel>
          <Select onValueChange={field.onChange} value={field.value}>
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a categoria..." />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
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
