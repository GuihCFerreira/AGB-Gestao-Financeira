import {
  createSubscription,
  updateSubscription,
} from "@/app/_actions/subscriptions";
import { CreditCardField } from "@/app/_components/credit-card-field";
import { MoneyInput } from "@/app/_components/money-input";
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
  FormDescription,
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
import { EXPENSE_CATEGORY_OPTIONS } from "@/app/_constants/transactions";
import {
  type CreditCard,
  formatDate,
  getLastChargeDate,
  type Subscription,
  type SubscriptionForm as SubscriptionFormValues,
  subscriptionFormSchema,
  SubscriptionScope,
  TransactionCategory,
} from "@finance-ai/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import ScopeDialog from "@/app/_components/scope-dialog";
import {
  getCurrentBlockedReason,
  getCurrentMonthHint,
} from "./current-transaction";

const DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => String(index + 1));

const getUpdateScopeOptions = (
  subscription: Subscription,
  endDateChanged: boolean,
) => {
  const blockedReason = getCurrentBlockedReason(subscription);
  return [
    {
      scope: SubscriptionScope.CURRENT,
      label: "Somente este mês",
      disabledReason:
        blockedReason ??
        (endDateChanged
          ? "A data da última cobrança vale para a assinatura toda, então não dá para mudar somente este mês."
          : undefined),
    },
    {
      scope: SubscriptionScope.CURRENT_AND_NEXT,
      label: "Atual e próximos",
      disabledReason: blockedReason,
    },
    { scope: SubscriptionScope.NEXT, label: "Somente próximos" },
  ];
};

interface UpsertSubscriptionDialogProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  subscription?: Subscription;
  creditCards: CreditCard[];
}

type SubscriptionFormProps = Omit<UpsertSubscriptionDialogProps, "isOpen">;

const SubscriptionForm = ({
  setIsOpen,
  subscription,
  creditCards,
}: SubscriptionFormProps) => {
  // Edição já validada, à espera da escolha do alcance.
  const [pendingUpdate, setPendingUpdate] =
    useState<SubscriptionFormValues | null>(null);
  const { saveExpense, receivableDialog } = useReceivableChoice();
  const form = useForm<SubscriptionFormValues>({
    resolver: zodResolver(subscriptionFormSchema),
    defaultValues: {
      name: "",
      category: TransactionCategory.OTHER,
      chargeToCreditCard: true,
      endDate: null,
      ...subscription,
      creditCardId: subscription?.creditCardId ?? creditCards[0]?.id ?? null,
    },
  });

  const [day, endDate, chargeToCreditCard] = form.watch([
    "day",
    "endDate",
    "chargeToCreditCard",
  ]);
  const lastChargeDate =
    day && subscriptionFormSchema.shape.endDate.safeParse(endDate).success
      ? getLastChargeDate({ day, endDate })
      : null;

  const onSubmit = async (data: SubscriptionFormValues) => {
    if (subscription) {
      setPendingUpdate(data);
      return;
    }
    try {
      await createSubscription(data);
      setIsOpen(false);
      toast.success("Assinatura adicionada com sucesso!");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar assinatura.");
    }
  };

  const handleScopeSelect = async (scope: SubscriptionScope) => {
    if (!subscription || !pendingUpdate) return;
    try {
      const { error, isCanceled } = await saveExpense((receivableUpdate) =>
        updateSubscription(
          subscription.id,
          { ...pendingUpdate, scope },
          receivableUpdate,
        ),
      );
      if (isCanceled) return;
      if (error) {
        toast.error(error);
        return;
      }
      setIsOpen(false);
      toast.success("Assinatura atualizada com sucesso!");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar assinatura.");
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
              <FormLabel>Nome</FormLabel>
              <FormControl>
                <Input placeholder="Ex.: Claude" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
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
                  onValueChange={({ floatValue }) => field.onChange(floatValue)}
                  onBlur={field.onBlur}
                  disabled={field.disabled}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid items-start gap-6 sm:grid-cols-2 sm:gap-4">
          <FormField
            control={form.control}
            name="day"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Dia da cobrança</FormLabel>
                <Select
                  onValueChange={(day) => field.onChange(Number(day))}
                  defaultValue={field.value?.toString()}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o dia..." />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {DAY_OPTIONS.map((day) => (
                      <SelectItem key={day} value={day}>
                        {day}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {field.value > 28 && (
                  <FormDescription>
                    Nos meses mais curtos, a cobrança cai no último dia.
                  </FormDescription>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="endDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Última cobrança (opcional)</FormLabel>
                <FormControl>
                  <Input
                    type="date"
                    className="[color-scheme:dark]"
                    {...field}
                    value={field.value ?? ""}
                    onChange={(event) =>
                      field.onChange(event.target.value || null)
                    }
                  />
                </FormControl>
                <FormDescription>
                  {lastChargeDate
                    ? `A última cobrança será em ${formatDate(lastChargeDate)}.`
                    : "Deixe em branco se a conta não tem data para acabar."}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid items-start gap-6 sm:grid-cols-2 sm:gap-4">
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
          <FormField
            control={form.control}
            name="chargeToCreditCard"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Lançar no cartão de crédito?</FormLabel>
                <Select
                  onValueChange={(value) => field.onChange(value === "true")}
                  defaultValue={String(field.value)}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="true">Sim</SelectItem>
                    <SelectItem value="false">Não</SelectItem>
                  </SelectContent>
                </Select>
                {field.value && creditCards.length === 0 && (
                  <FormDescription>
                    Vai entrar no primeiro cartão que você cadastrar.
                  </FormDescription>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        {chargeToCreditCard && creditCards.length > 1 && (
          <CreditCardField control={form.control} creditCards={creditCards} />
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            {subscription ? "Atualizar" : "Adicionar"}
          </Button>
        </DialogFooter>
      </form>

      {subscription && (
        <ScopeDialog
          isOpen={Boolean(pendingUpdate)}
          setIsOpen={() => setPendingUpdate(null)}
          title="Aplicar a alteração em quais meses?"
          description={`Os meses anteriores não mudam em nenhuma das opções.${getCurrentMonthHint(subscription)}`}
          options={getUpdateScopeOptions(
            subscription,
            pendingUpdate !== null &&
              pendingUpdate.endDate !== subscription.endDate,
          )}
          onSelect={handleScopeSelect}
        />
      )}
      {receivableDialog}
    </Form>
  );
};

const UpsertSubscriptionDialog = ({
  isOpen,
  setIsOpen,
  subscription,
  creditCards,
}: UpsertSubscriptionDialogProps) => {
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {subscription ? "Atualizar" : "Criar"} assinatura
          </DialogTitle>
          <DialogDescription>Insira as informações abaixo</DialogDescription>
        </DialogHeader>

        <SubscriptionForm
          setIsOpen={setIsOpen}
          subscription={subscription}
          creditCards={creditCards}
        />
      </DialogContent>
    </Dialog>
  );
};

export default UpsertSubscriptionDialog;
