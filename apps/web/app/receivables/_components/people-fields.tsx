import { MoneyInput } from "@/app/_components/money-input";
import { Button } from "@/app/_components/ui/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type ReceivableForm,
  type ReceivablePerson,
  ReceivableSplit,
} from "@agb-finance/shared";
import { PlusIcon, XIcon } from "lucide-react";
import { useFieldArray, type UseFormReturn } from "react-hook-form";

interface PeopleFieldsProps {
  form: UseFormReturn<ReceivableForm>;
  /** Valor de cada pendente e a minha parte. Falta enquanto não há total. */
  result: { amounts: number[]; myShare: number } | null;
  /** Quem já pagou, que não muda mais. */
  paid: ReceivablePerson[];
  /** Se a minha linha aparece. Falso quando paguei só pelos outros. */
  showsMe: boolean;
}

const formatAmount = (amount: number | undefined) =>
  amount === undefined ? "—" : formatCurrency(amount);

const PeopleFields = ({ form, result, paid, showsMe }: PeopleFieldsProps) => {
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "people",
    keyName: "key",
  });
  const isManual = form.watch("split") === ReceivableSplit.MANUAL;

  // A minha linha é sempre a primeira. Marcar outra pessoa troca os nomes.
  const setMe = (index: number) => {
    const { myName, people } = form.getValues();
    form.setValue("myName", people[index]!.name);
    form.setValue(`people.${index}.name`, myName);
  };

  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-sm font-medium">Pessoas</legend>
      {showsMe && (
        <>
          <p className="text-muted-foreground text-sm">
            Marque qual delas é você. A sua parte é o que sobrar do total.
          </p>
          <div className="flex items-start gap-2">
            <input
              type="radio"
              name="me"
              checked
              readOnly
              aria-label="Eu"
              className="accent-primary mt-3 size-4 shrink-0"
            />
            <FormField
              control={form.control}
              name="myName"
              render={({ field }) => (
                <FormItem className="min-w-0 flex-1">
                  <FormControl>
                    <Input aria-label="Meu nome" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <p className="w-24 shrink-0 pt-2.5 text-right text-sm font-bold sm:w-32">
              {formatAmount(result?.myShare)}
            </p>
            <span className="w-8 shrink-0" />
          </div>
        </>
      )}
      {paid.map(({ id, name, amount }) => (
        <div key={id} className="flex items-center gap-2 text-sm">
          {showsMe && <span className="w-4 shrink-0" />}
          <p className="min-w-0 flex-1 break-words px-3">
            {name} <span className="text-primary">(pago)</span>
          </p>
          <p className="w-24 shrink-0 text-right sm:w-32">
            {formatCurrency(amount)}
          </p>
          <span className="w-8 shrink-0" />
        </div>
      ))}
      {fields.map(({ key }, index) => (
        <div key={key} className="flex items-start gap-2">
          {showsMe && (
            <input
              type="radio"
              name="me"
              checked={false}
              onChange={() => setMe(index)}
              aria-label={`A pessoa ${index + 1} sou eu`}
              title="Sou eu"
              className="accent-primary mt-3 size-4 shrink-0"
            />
          )}
          <FormField
            control={form.control}
            name={`people.${index}.name`}
            render={({ field }) => (
              <FormItem className="min-w-0 flex-1">
                <FormControl>
                  <Input
                    placeholder="Nome"
                    aria-label={`Nome da pessoa ${index + 1}`}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {isManual ? (
            <FormField
              control={form.control}
              name={`people.${index}.amount`}
              render={({ field }) => (
                <FormItem className="w-24 shrink-0 sm:w-32">
                  <FormControl>
                    <MoneyInput
                      placeholder="R$ 0,00"
                      aria-label={`Valor da pessoa ${index + 1}`}
                      className="px-2 text-right sm:px-3"
                      value={field.value ?? ""}
                      onValueChange={({ floatValue }) =>
                        field.onChange(floatValue ?? null)
                      }
                      onBlur={field.onBlur}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <p className="w-24 shrink-0 pt-2.5 text-right text-sm sm:w-32">
              {formatAmount(result?.amounts[index])}
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground w-8 shrink-0"
            aria-label={`Remover a pessoa ${index + 1}`}
            disabled={fields.length + paid.length === 1}
            onClick={() => remove(index)}
          >
            <XIcon />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => append({ name: "", amount: null })}
      >
        <PlusIcon />
        Adicionar pessoa
      </Button>
    </fieldset>
  );
};

export default PeopleFields;
