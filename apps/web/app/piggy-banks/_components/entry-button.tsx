"use client";

import {
  depositInPiggyBank,
  withdrawFromPiggyBank,
} from "@/app/_actions/piggy-banks";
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
  DialogTrigger,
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
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import {
  getToday,
  type PiggyBank,
  type PiggyBankEntryForm,
  piggyBankEntryFormSchema,
} from "@agb-finance/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownToLineIcon, ArrowUpFromLineIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

const WITHDRAWAL_OPTIONS = [
  { isTotal: true, label: "Total" },
  { isTotal: false, label: "Parcial" },
];

interface EntryButtonProps {
  piggyBank: PiggyBank;
  isWithdrawal?: boolean;
}

interface EntryFormProps extends EntryButtonProps {
  onSaved: () => void;
}

const EntryForm = ({
  piggyBank: { id, available },
  isWithdrawal,
  onSaved,
}: EntryFormProps) => {
  const [isTotal, setIsTotal] = useState(Boolean(isWithdrawal));
  const form = useForm<PiggyBankEntryForm>({
    resolver: zodResolver(
      piggyBankEntryFormSchema.refine(
        ({ amount }) => !isWithdrawal || amount <= available,
        {
          path: ["amount"],
          error: `O saque não pode passar de ${formatCurrency(available)}.`,
        },
      ),
    ),
    defaultValues: {
      amount: isWithdrawal ? available : undefined,
      date: getToday(),
    },
  });

  const handleTotalChange = (newIsTotal: boolean) => {
    setIsTotal(newIsTotal);
    form.reset({
      amount: newIsTotal ? available : undefined,
      date: form.getValues("date"),
    });
  };

  const onSubmit = async (data: PiggyBankEntryForm) => {
    const isSaved = await runAction(
      () =>
        isWithdrawal
          ? withdrawFromPiggyBank(id, data)
          : depositInPiggyBank(id, data),
      {
        success: `${isWithdrawal ? "Saque" : "Depósito"} registrado com sucesso!`,
        error: `Erro ao registrar o ${isWithdrawal ? "saque" : "depósito"}.`,
      },
    );
    if (isSaved) onSaved();
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {isWithdrawal && (
          <div className="grid grid-cols-2 gap-3">
            {WITHDRAWAL_OPTIONS.map((option) => (
              <Button
                key={option.label}
                type="button"
                variant="outline"
                aria-pressed={isTotal === option.isTotal}
                className="aria-pressed:border-primary aria-pressed:text-primary"
                onClick={() => handleTotalChange(option.isTotal)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        )}
        <FormField
          // Sem remontar, o campo não ficaria vazio ao trocar para parcial.
          key={String(isTotal)}
          control={form.control}
          name="amount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Valor</FormLabel>
              <FormControl>
                <MoneyInput
                  placeholder="Digite o valor..."
                  value={field.value ?? ""}
                  onValueChange={({ floatValue }) => field.onChange(floatValue)}
                  onBlur={field.onBlur}
                  disabled={isTotal}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Data</FormLabel>
              <FormControl>
                <Input
                  type="date"
                  className="[color-scheme:dark]"
                  max={getToday()}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <DialogFooter className="flex-row justify-end max-sm:[&>button]:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            {isWithdrawal ? "Confirmar saque" : "Confirmar depósito"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

/** Botão e modal para depositar no cofrinho ou sacar dele. */
const EntryButton = ({ piggyBank, isWithdrawal }: EntryButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const { name, available } = piggyBank;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {isWithdrawal ? (
          <Button
            variant="outline"
            className="rounded-full font-bold"
            disabled={available === 0}
          >
            Sacar
            <ArrowUpFromLineIcon />
          </Button>
        ) : (
          <Button className="rounded-full font-bold">
            Depositar
            <ArrowDownToLineIcon />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isWithdrawal ? "Sacar de" : "Depositar em"} {name}
          </DialogTitle>
          <DialogDescription>
            {isWithdrawal
              ? `O valor volta para o seu saldo real. Disponível: ${formatCurrency(available)}`
              : "O valor sai do seu saldo real, como um investimento."}
          </DialogDescription>
        </DialogHeader>
        <EntryForm
          piggyBank={piggyBank}
          isWithdrawal={isWithdrawal}
          onSaved={() => setIsOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
};

export default EntryButton;
