import { createReceivable, updateReceivable } from "@/app/_actions/receivables";
import { MoneyInput } from "@/app/_components/money-input";
import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/_components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import { Label } from "@/app/_components/ui/label";
import { Switch } from "@/app/_components/ui/switch";
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import {
  isRoundingLeftover,
  type Receivable,
  type ReceivableExpense,
  type ReceivableForm as ReceivableFormValues,
  receivableFormSchema,
  ReceivableSplit,
  splitReceivable,
  sumMoney,
} from "@agb-finance/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import ExpensePicker from "./expense-picker";
import PeopleFields from "./people-fields";

const DEFAULT_MY_NAME = "Eu";

const SPLIT_OPTIONS = [
  { value: ReceivableSplit.EQUAL, label: "Igual" },
  { value: ReceivableSplit.MANUAL, label: "Manual" },
];

interface UpsertReceivableDialogProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  /** Despesas que ainda não estão em outra conta. */
  expenses: ReceivableExpense[];
  receivable?: Receivable;
}

type ReceivableFormProps = Omit<UpsertReceivableDialogProps, "isOpen">;

const ReceivableForm = ({
  setIsOpen,
  expenses,
  receivable,
}: ReceivableFormProps) => {
  const paid = receivable?.people.filter(({ paidOn }) => paidOn) ?? [];
  const pending = receivable?.people.filter(({ paidOn }) => !paidOn);
  const options = receivable?.expense
    ? [receivable.expense, ...expenses]
    : expenses;

  const [isLinked, setIsLinked] = useState(Boolean(receivable?.expense));
  const form = useForm<ReceivableFormValues>({
    resolver: zodResolver(receivableFormSchema),
    defaultValues: {
      name: receivable?.name ?? "",
      totalAmount: receivable && !receivable.expense ? receivable.total : null,
      expense: receivable?.expense
        ? { type: receivable.expense.type, id: receivable.expense.id }
        : null,
      // Depois que alguém paga, os valores só mudam um a um.
      split:
        paid.length > 0
          ? ReceivableSplit.MANUAL
          : (receivable?.split ?? ReceivableSplit.EQUAL),
      // Um valor que sobrou para mim depois de uma mudança também conta.
      includesMe: receivable
        ? receivable.includesMe ||
          (receivable.split === ReceivableSplit.MANUAL &&
            !isRoundingLeftover(receivable.myShare, receivable.people.length))
        : true,
      myName: receivable?.myName ?? DEFAULT_MY_NAME,
      people: pending?.map(({ id, name, amount }) => ({
        id,
        name,
        amount,
      })) ?? [{ name: "", amount: null }],
    },
  });
  const { totalAmount, expense, split, includesMe, people } = form.watch();
  const selectedExpense = options.find(({ id }) => id === expense?.id);
  const total = selectedExpense?.amount ?? totalAmount;
  const result = total
    ? splitReceivable({
        total,
        split,
        includesMe,
        amounts: people.map(({ amount }) => amount ?? 0),
        paidAmounts: paid.map(({ amount }) => amount),
      })
    : null;
  const othersTotal = sumMoney([
    ...(result?.amounts ?? []),
    ...paid.map(({ amount }) => amount),
  ]);
  // Depois que alguém paga, o que sobrar fica comigo de qualquer forma.
  const canChooseMe = paid.length === 0;
  const isMissingAmount =
    canChooseMe &&
    !includesMe &&
    result !== null &&
    !isRoundingLeftover(result.myShare, people.length);
  const splitError =
    result?.error ??
    (isMissingAmount
      ? `Faltam ${formatCurrency(result!.myShare)} para fechar o total. Ajuste os valores ou inclua a sua parte.`
      : null);

  const handleLinkedChange = (checked: boolean) => {
    setIsLinked(checked);
    form.setValue("expense", null);
    form.setValue("totalAmount", null);
    form.clearErrors("totalAmount");
  };

  const handleExpenseSelect = (selected: ReceivableExpense | null) => {
    form.setValue(
      "expense",
      selected && { type: selected.type, id: selected.id },
    );
    form.clearErrors("totalAmount");
    if (selected && !form.getValues("name")) {
      form.setValue("name", selected.name, { shouldValidate: true });
    }
  };

  const handleIncludesMeChange = (checked: boolean) => {
    form.setValue("includesMe", checked);
    // O campo some, então não pode ficar com um erro que ninguém vê.
    if (!checked && !form.getValues("myName").trim()) {
      form.setValue("myName", DEFAULT_MY_NAME);
      form.clearErrors("myName");
    }
  };

  const handleSplitChange = (newSplit: ReceivableSplit) => {
    // A manual parte dos valores que a igual calculou.
    if (newSplit === ReceivableSplit.MANUAL && result) {
      result.amounts.forEach((amount, index) =>
        form.setValue(`people.${index}.amount`, amount),
      );
    }
    form.setValue("split", newSplit);
    form.clearErrors("people");
  };

  const onSubmit = async (data: ReceivableFormValues) => {
    if (splitError) {
      toast.error(splitError);
      return;
    }
    const isSaved = await runAction(
      () =>
        receivable
          ? updateReceivable(receivable.id, data)
          : createReceivable(data),
      {
        success: `Conta ${receivable ? "atualizada" : "adicionada"} com sucesso!`,
        error: "Erro ao salvar conta a receber.",
      },
    );
    if (isSaved) setIsOpen(false);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="flex items-center gap-3">
          <Switch
            id="receivable-linked"
            checked={isLinked}
            onCheckedChange={handleLinkedChange}
          />
          <Label htmlFor="receivable-linked">
            Vincular a uma despesa já lançada
          </Label>
        </div>
        {isLinked && (
          <div className="space-y-2">
            <ExpensePicker
              expenses={options}
              selected={selectedExpense}
              onSelect={handleExpenseSelect}
            />
            {form.formState.errors.totalAmount && (
              <p className="text-sm font-medium text-red-500">
                Escolha uma despesa.
              </p>
            )}
          </div>
        )}
        <div
          className={
            isLinked ? "" : "grid items-start gap-6 sm:grid-cols-2 sm:gap-4"
          }
        >
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nome da conta</FormLabel>
                <FormControl>
                  <Input placeholder="Ex.: Lanche com amigos" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {!isLinked && (
            <FormField
              control={form.control}
              name="totalAmount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Valor total</FormLabel>
                  <FormControl>
                    <MoneyInput
                      placeholder="Digite o valor..."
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
          )}
        </div>
        {paid.length > 0 ? (
          <p className="text-muted-foreground text-sm">
            Alguém já pagou, então a divisão não é mais refeita. Você pode mudar
            só os valores de quem está pendente.
          </p>
        ) : (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Divisão</legend>
            <div className="grid grid-cols-2 gap-3">
              {SPLIT_OPTIONS.map(({ value, label }) => (
                <Button
                  key={value}
                  type="button"
                  variant="outline"
                  aria-pressed={split === value}
                  className="aria-pressed:border-primary aria-pressed:text-primary"
                  onClick={() => handleSplitChange(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {split === ReceivableSplit.EQUAL && (
              <p className="text-muted-foreground text-sm">
                O valor por pessoa é arredondado para cima, de R$ 0,05 em R$
                0,05.
              </p>
            )}
          </fieldset>
        )}
        {canChooseMe && (
          <FormField
            control={form.control}
            name="includesMe"
            render={({ field }) => (
              <FormItem className="flex items-center gap-3 space-y-0">
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={handleIncludesMeChange}
                  />
                </FormControl>
                <div className="space-y-1">
                  <FormLabel>Tenho uma parte nessa conta</FormLabel>
                  <FormDescription>
                    {field.value
                      ? "Desligue se você pagou só pelos outros."
                      : "Os outros devolvem o valor inteiro."}
                  </FormDescription>
                </div>
              </FormItem>
            )}
          />
        )}
        <PeopleFields
          form={form}
          result={result}
          paid={paid}
          showsMe={includesMe || (!canChooseMe && (result?.myShare ?? 0) !== 0)}
        />
        {result && total && (
          <p
            role="status"
            className={`rounded-md border p-3 text-sm ${splitError ? "border-red-500 text-red-500" : ""}`}
          >
            {splitError ??
              (includesMe || result.myShare > 0
                ? `De ${formatCurrency(total)}, os outros me devem ${formatCurrency(othersTotal)} e a minha parte é ${formatCurrency(result.myShare)}.`
                : `De ${formatCurrency(total)}, os outros me devem ${formatCurrency(othersTotal)}.`)}
          </p>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            {receivable ? "Atualizar" : "Adicionar"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

const UpsertReceivableDialog = ({
  isOpen,
  setIsOpen,
  ...formProps
}: UpsertReceivableDialogProps) => (
  <Dialog open={isOpen} onOpenChange={setIsOpen}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {formProps.receivable ? "Atualizar" : "Criar"} conta a receber
        </DialogTitle>
        <DialogDescription>
          Um valor que você pagou e outras pessoas vão devolver em parte
        </DialogDescription>
      </DialogHeader>
      <ReceivableForm setIsOpen={setIsOpen} {...formProps} />
    </DialogContent>
  </Dialog>
);

export default UpsertReceivableDialog;
