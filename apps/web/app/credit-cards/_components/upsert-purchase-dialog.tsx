import { createPurchase, updatePurchase } from "@/app/_actions/credit-cards";
import { CreditCardField } from "@/app/_components/credit-card-field";
import { MoneyInput } from "@/app/_components/money-input";
import ScopeDialog from "@/app/_components/scope-dialog";
import { Button } from "@/app/_components/ui/button";
import { useReceivableChoice } from "@/app/_components/use-receivable-choice";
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/_components/ui/select";
import { Switch } from "@/app/_components/ui/switch";
import { EXPENSE_CATEGORY_OPTIONS } from "@/app/_constants/transactions";
import {
  type CreditCard,
  getToday,
  type InvoiceItem,
  type InvoicePurchase,
  MAX_INSTALLMENTS,
  PurchaseAmountType,
  type PurchaseForm as PurchaseFormValues,
  purchaseFormSchema,
  PurchaseScope,
  TransactionCategory,
} from "@finance-ai/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import PurchasePreview from "./purchase-preview";
import { getPurchaseScopeOptions } from "./purchase-scope";

/** Se a edição muda as faturas em que as parcelas caem. */
const changesInvoices = (
  data: Partial<PurchaseFormValues>,
  purchase: InvoicePurchase,
) =>
  data.date !== purchase.date ||
  data.creditCardId !== purchase.creditCardId ||
  data.installments !== purchase.installments;

interface UpsertPurchaseDialogProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  creditCards: CreditCard[];
  creditCardId: string;
  /** Parcela pela qual a compra está sendo editada. */
  item?: InvoiceItem & { purchase: InvoicePurchase };
}

type PurchaseFormProps = Omit<UpsertPurchaseDialogProps, "isOpen">;

const PurchaseForm = ({
  setIsOpen,
  creditCards,
  creditCardId,
  item,
}: PurchaseFormProps) => {
  const purchase = item?.purchase;
  // Edição já validada, à espera da escolha do alcance.
  const [pendingUpdate, setPendingUpdate] = useState<PurchaseFormValues | null>(
    null,
  );
  const form = useForm<PurchaseFormValues>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      name: item?.name ?? "",
      amount: purchase?.totalAmount,
      amountType: PurchaseAmountType.TOTAL,
      category: item?.category ?? TransactionCategory.OTHER,
      creditCardId,
      date: purchase?.date ?? getToday(),
      installments: purchase?.installments ?? 1,
    },
  });
  const values = form.watch();
  const { saveExpense, receivableDialog } = useReceivableChoice();

  const saveUpdate = async (data: PurchaseFormValues, scope: PurchaseScope) => {
    if (!purchase) return;
    try {
      const { error, isCanceled } = await saveExpense((receivableUpdate) =>
        updatePurchase(purchase.id, { ...data, scope }, receivableUpdate),
      );
      if (isCanceled) return;
      if (error) {
        toast.error(error);
        return;
      }
      setIsOpen(false);
      toast.success("Compra atualizada com sucesso!");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar compra.");
    }
  };

  const onSubmit = async (data: PurchaseFormValues) => {
    if (purchase) {
      if (purchase.installments > 1) setPendingUpdate(data);
      else await saveUpdate(data, PurchaseScope.ALL);
      return;
    }
    try {
      await createPurchase(data);
      setIsOpen(false);
      toast.success("Compra adicionada com sucesso!");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar compra.");
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Descrição</FormLabel>
              <FormControl>
                <Input placeholder="Ex.: Mercado" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="space-y-3">
          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {values.amountType === PurchaseAmountType.TOTAL
                    ? "Valor total"
                    : "Valor da parcela"}
                </FormLabel>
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
            name="amountType"
            render={({ field }) => (
              <FormItem className="flex items-center gap-3 space-y-0">
                <FormControl>
                  <Switch
                    checked={field.value === PurchaseAmountType.INSTALLMENT}
                    onCheckedChange={(checked) =>
                      field.onChange(
                        checked
                          ? PurchaseAmountType.INSTALLMENT
                          : PurchaseAmountType.TOTAL,
                      )
                    }
                  />
                </FormControl>
                <FormLabel>Informar o valor da parcela</FormLabel>
              </FormItem>
            )}
          />
        </div>
        <div className="grid items-start gap-6 sm:grid-cols-2 sm:gap-4">
          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Data da compra</FormLabel>
                <FormControl>
                  <Input
                    type="date"
                    className="[color-scheme:dark]"
                    readOnly={purchase?.hasLocked}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="installments"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Parcelas</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_INSTALLMENTS}
                    readOnly={purchase?.hasLocked}
                    {...field}
                    value={field.value ?? ""}
                    onChange={({ target }) =>
                      field.onChange(
                        target.value ? target.valueAsNumber : undefined,
                      )
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div
          className={
            creditCards.length > 1
              ? "grid items-start gap-6 sm:grid-cols-2 sm:gap-4"
              : ""
          }
        >
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Categoria</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a categoria..." />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {EXPENSE_CATEGORY_OPTIONS.map((option) => (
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
          {creditCards.length > 1 && (
            <CreditCardField
              control={form.control}
              creditCards={creditCards}
              disabled={purchase?.hasLocked}
            />
          )}
        </div>

        {purchase && !changesInvoices(values, purchase) ? (
          purchase.installments > 1 && (
            <p className="text-muted-foreground text-sm">
              {purchase.hasLocked &&
                "Há parcelas em faturas fechadas ou pagas, então a data, o cartão e o número de parcelas não podem mudar. "}
              Se o valor total mudar, a diferença é dividida entre as parcelas
              alteradas.
            </p>
          )
        ) : (
          <PurchasePreview
            purchase={values}
            creditCard={creditCards.find(
              ({ id }) => id === values.creditCardId,
            )}
          />
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            {purchase ? "Atualizar" : "Adicionar"}
          </Button>
        </DialogFooter>
      </form>

      {purchase && (
        <ScopeDialog
          isOpen={Boolean(pendingUpdate)}
          setIsOpen={() => setPendingUpdate(null)}
          title="Aplicar a alteração em quais parcelas?"
          description="Parcelas de faturas fechadas ou pagas não mudam em nenhuma das opções."
          options={getPurchaseScopeOptions(
            purchase,
            pendingUpdate !== null && changesInvoices(pendingUpdate, purchase),
          )}
          onSelect={async (scope) => {
            if (pendingUpdate) await saveUpdate(pendingUpdate, scope);
          }}
        />
      )}
      {receivableDialog}
    </Form>
  );
};

const UpsertPurchaseDialog = ({
  isOpen,
  setIsOpen,
  ...formProps
}: UpsertPurchaseDialogProps) => {
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {formProps.item ? "Atualizar" : "Adicionar"} compra
          </DialogTitle>
          <DialogDescription>Insira as informações abaixo</DialogDescription>
        </DialogHeader>

        <PurchaseForm setIsOpen={setIsOpen} {...formProps} />
      </DialogContent>
    </Dialog>
  );
};

export default UpsertPurchaseDialog;
