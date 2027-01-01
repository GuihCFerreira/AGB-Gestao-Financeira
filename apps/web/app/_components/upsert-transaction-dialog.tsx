import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  getToday,
  isCategoryAllowed,
  toDateString,
  type TransactionForm as TransactionFormValues,
  transactionFormSchema,
  TransactionPaymentMethod,
  TransactionType,
} from "@agb-finance/shared";
import { useForm } from "react-hook-form";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/form";
import { Input } from "./ui/input";
import { Switch } from "./ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  SETTLED_LABEL,
  TRANSACTION_PAYMENT_METHOD_OPTIONS,
  TRANSACTION_TYPE_OPTIONS,
} from "../_constants/transactions";
import {
  useCategories,
  useDefaultCategoryId,
  usePiggyBankCategoryId,
} from "./categories-provider";
import { CategoryField } from "./category-field";
import { MoneyInput } from "./money-input";
import { PiggyBankField } from "./piggy-bank-field";
import { useReceivableChoice } from "./use-receivable-choice";
import { DatePicker } from "./ui/date-picker";
import { upsertTransaction } from "../_actions/transactions";
import { toast } from "sonner";
import { useRef } from "react";

interface UpsertDialogTransactionProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  transactionId?: string;
  defaultValues?: TransactionFormValues;
}

const isFuture = (date = new Date()) => toDateString(date) > getToday();

type TransactionFormProps = Omit<UpsertDialogTransactionProps, "isOpen">;

const TransactionForm = ({
  setIsOpen,
  defaultValues,
  transactionId,
}: TransactionFormProps) => {
  const isUpdate = Boolean(transactionId);
  // Só despesas têm essa escolha. Nas novas, e nos outros tipos que virarem
  // despesa, o padrão é já ter sido paga, a não ser que a data seja futura.
  const savedIsSettled =
    defaultValues?.type === TransactionType.EXPENSE
      ? defaultValues.isSettled
      : undefined;
  const wasSettled = savedIsSettled === true;
  const isDefaultSettled = useRef(savedIsSettled === undefined);
  const categories = useCategories();
  const defaultCategoryId = useDefaultCategoryId();
  const piggyBankCategoryId = usePiggyBankCategoryId();
  // O tipo, o nome e o cofrinho de um saque não mudam.
  const isWithdrawal =
    defaultValues?.type === TransactionType.DEPOSIT &&
    defaultValues.piggyBankId !== null;
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      amount: 50,
      name: "",
      type: TransactionType.EXPENSE,
      categoryId: defaultCategoryId,
      paymentMethod: TransactionPaymentMethod.CASH,
      date: new Date(),
      ...defaultValues,
      piggyBankId: isWithdrawal ? null : (defaultValues?.piggyBankId ?? null),
      isSettled: savedIsSettled ?? !isFuture(defaultValues?.date),
    },
  });
  const type = form.watch("type");
  const { saveExpense, receivableDialog } = useReceivableChoice();

  const handleTypeChange = (newType: TransactionType) => {
    form.setValue("type", newType, { shouldDirty: true });
    const categoryId = form.getValues("categoryId");
    const category = categories.find(({ id }) => id === categoryId);
    if (category && !isCategoryAllowed(category, newType)) {
      form.setValue("categoryId", defaultCategoryId);
    }
    if (newType !== TransactionType.INVESTMENT) {
      form.setValue("piggyBankId", null);
    }
  };

  const handlePiggyBankChange = (piggyBankId: string | null) => {
    form.setValue("piggyBankId", piggyBankId, { shouldDirty: true });
    // Só troca a categoria se a pessoa ainda não escolheu uma.
    if (
      piggyBankId &&
      piggyBankCategoryId &&
      form.getValues("categoryId") === defaultCategoryId
    ) {
      form.setValue("categoryId", piggyBankCategoryId);
    }
  };

  const handleSettledChange = (isSettled: boolean) => {
    isDefaultSettled.current = false;
    form.setValue("isSettled", isSettled, { shouldDirty: true });
  };

  // Compras no cartão são lançadas na tela de Cartões, para entrar na fatura.
  // A opção só aparece em transações antigas que já a usavam.
  const paymentMethodOptions = TRANSACTION_PAYMENT_METHOD_OPTIONS.filter(
    ({ value }) =>
      value !== TransactionPaymentMethod.CREDIT_CARD ||
      value === defaultValues?.paymentMethod,
  );

  const onSubmit = async (data: TransactionFormValues) => {
    try {
      const { error, isCanceled } = await saveExpense((receivableUpdate) =>
        upsertTransaction(data, transactionId, receivableUpdate),
      );
      if (isCanceled) return;
      if (error) {
        toast.error(error);
        return;
      }
      setIsOpen(false);
      toast.success(
        `Transação ${isUpdate ? "atualizada" : "adicionada"} com sucesso!`,
      );
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar transação.");
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="tall:space-y-8 space-y-5"
      >
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nome</FormLabel>
              <FormControl>
                <Input
                  placeholder="Digite o nome..."
                  {...field}
                  disabled={isWithdrawal}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="tall:grid-cols-1 tall:gap-8 grid grid-cols-2 items-start gap-4">
          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Valor</FormLabel>
                <FormControl>
                  <MoneyInput
                    placeholder="Digite o valor..."
                    value={field.value}
                    onValueChange={({ floatValue }) =>
                      field.onChange(floatValue)
                    }
                    onBlur={field.onBlur}
                    disabled={field.disabled}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo</FormLabel>
                <Select
                  onValueChange={handleTypeChange}
                  defaultValue={field.value}
                  disabled={isWithdrawal}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo..." />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {TRANSACTION_TYPE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="tall:grid-cols-1 tall:gap-8 grid grid-cols-2 items-start gap-4">
          <CategoryField control={form.control} type={type} />
          <FormField
            control={form.control}
            name="paymentMethod"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Método de pagamento</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione um método de pagamento..." />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {paymentMethodOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Data</FormLabel>
              <DatePicker
                value={field.value}
                max={
                  isWithdrawal || type === TransactionType.INVESTMENT
                    ? new Date()
                    : undefined
                }
                onChange={(date) => {
                  field.onChange(date);
                  if (isDefaultSettled.current) {
                    form.setValue("isSettled", !isFuture(date));
                  }
                }}
              />
              <FormMessage />
            </FormItem>
          )}
        />
        {type === TransactionType.INVESTMENT && (
          <PiggyBankField
            control={form.control}
            currentId={defaultValues?.piggyBankId}
            onChange={handlePiggyBankChange}
          />
        )}
        {type === TransactionType.EXPENSE && (
          <FormField
            control={form.control}
            name="isSettled"
            render={({ field }) => (
              <FormItem className="flex items-center gap-3 space-y-0">
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={handleSettledChange}
                    disabled={wasSettled}
                  />
                </FormControl>
                <div className="space-y-1">
                  <FormLabel>Já foi {SETTLED_LABEL.toLowerCase()}</FormLabel>
                  <FormDescription>
                    {wasSettled && "Não é possível desfazer."}
                    {!wasSettled &&
                      (field.value
                        ? "Sai do saldo real."
                        : "Conta só no saldo previsto até ser pago.")}
                  </FormDescription>
                </div>
              </FormItem>
            )}
          />
        )}

        <DialogFooter className="flex-row justify-end max-sm:[&>button]:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            {isUpdate ? "Atualizar" : "Adicionar"}
          </Button>
        </DialogFooter>
      </form>
      {receivableDialog}
    </Form>
  );
};

const UpsertDialogTransaction = ({
  isOpen,
  setIsOpen,
  ...formProps
}: UpsertDialogTransactionProps) => {
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {formProps.transactionId ? "Atualizar" : "Criar"} transação
          </DialogTitle>
          <DialogDescription>Insira as informações abaixo</DialogDescription>
        </DialogHeader>

        {/* O conteúdo desmonta ao fechar, então o formulário sempre abre com
            os valores atuais. */}
        <TransactionForm setIsOpen={setIsOpen} {...formProps} />
      </DialogContent>
    </Dialog>
  );
};

export default UpsertDialogTransaction;
