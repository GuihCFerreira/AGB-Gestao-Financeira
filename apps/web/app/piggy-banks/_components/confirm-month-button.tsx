"use client";

import { confirmPlanMonth } from "@/app/_actions/piggy-banks";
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
  confirmPlanMonthSchema,
  type ConfirmPlanMonth,
  formatReferenceMonth,
  getToday,
  type PiggyBankPlan,
  type PiggyBankPlanTracking,
  type PlanMonth,
  type PlanProgress,
  simulateConfirmation,
  sumMoney,
} from "@agb-finance/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

const FOOTER_CLASS_NAME =
  "flex-row flex-wrap justify-end gap-2 sm:space-x-0 max-sm:[&>button]:flex-1";

const formSchema = confirmPlanMonthSchema.pick({ amount: true, date: true });
type ConfirmMonthValues = Pick<ConfirmPlanMonth, "amount" | "date">;

interface ShortageStepProps {
  plan: PiggyBankPlan;
  /** Situação do plano se a falta for distribuída. */
  distributed: PlanProgress;
  kept: PlanProgress;
  shortage: number;
  usedExtras: number;
  canDistribute: boolean;
}

/** Explica a falta e mostra como ficam os próximos meses. */
const ShortageStep = ({
  plan: { monthlyCeiling },
  distributed,
  kept,
  shortage,
  usedExtras,
  canDistribute,
}: ShortageStepProps) => {
  const changes = distributed.months.flatMap(
    ({ month, planned, status }, index) =>
      status === "PENDING"
        ? [{ month, planned, previous: kept.months[index]!.planned }]
        : [],
  );
  const exceedsCeiling =
    monthlyCeiling !== null &&
    changes.some(({ planned }) => planned > monthlyCeiling);

  return (
    <div className="space-y-4 text-sm">
      <p>
        Faltaram <span className="font-bold">{formatCurrency(shortage)}</span>{" "}
        neste mês
        {usedExtras > 0 &&
          `, já usando ${formatCurrency(usedExtras)} dos seus extras`}
        .
      </p>
      {canDistribute ? (
        <>
          <p>
            Quer distribuir esse valor entre os meses restantes? Eles ficariam
            assim:
          </p>
          <ul
            aria-label="Novos valores"
            tabIndex={0}
            className="max-h-52 overflow-y-auto rounded-md border p-3"
          >
            {changes.map(({ month, planned, previous }) => (
              <li
                key={month}
                className="flex flex-wrap justify-between gap-x-3 py-1"
              >
                <span className="text-muted-foreground first-letter:uppercase">
                  {formatReferenceMonth(month)}
                </span>
                <span>
                  <span className="text-muted-foreground">
                    {formatCurrency(previous)} →
                  </span>{" "}
                  <span className="font-bold">{formatCurrency(planned)}</span>
                </span>
              </li>
            ))}
          </ul>
          {exceedsCeiling && (
            <p className="text-amber-400">
              Com isso, há meses acima do seu teto de{" "}
              {formatCurrency(monthlyCeiling)}. Dá para distribuir mesmo assim.
            </p>
          )}
          <p className="text-muted-foreground">
            Se não distribuir, o valor fica em aberto no resumo, e os próximos
            extras o cobrem primeiro.
          </p>
        </>
      ) : (
        <p>
          Este é o último mês, então não há para onde distribuir. Vão faltar{" "}
          <span className="font-bold">{formatCurrency(kept.missing)}</span> para
          a meta. Depois de confirmar, você pode refazer o plano com um novo
          prazo.
        </p>
      )}
    </div>
  );
};

interface ConfirmMonthFormProps {
  piggyBankId: string;
  plan: PiggyBankPlan & { tracking: PiggyBankPlanTracking };
  progress: PlanProgress;
  nextMonth: PlanMonth;
  onConfirmed: () => void;
}

const ConfirmMonthForm = ({
  piggyBankId,
  plan,
  progress,
  nextMonth,
  onConfirmed,
}: ConfirmMonthFormProps) => {
  const [isChoosing, setIsChoosing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const form = useForm<ConfirmMonthValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { amount: nextMonth.planned, date: getToday() },
  });
  const amount = form.watch("amount") as number | null;

  const confirm = (distributes: boolean | null) =>
    startTransition(async () => {
      const isConfirmed = await runAction(
        () =>
          confirmPlanMonth(piggyBankId, {
            ...form.getValues(),
            month: nextMonth.month,
            distributes,
          }),
        {
          success: "Mês confirmado com sucesso!",
          error: "Erro ao confirmar o mês.",
        },
      );
      if (isConfirmed) onConfirmed();
    });

  const onSubmit = (data: ConfirmMonthValues) => {
    if (simulateConfirmation(plan, data.amount).shortage > 0) {
      setIsChoosing(true);
    } else {
      confirm(null);
    }
  };

  if (isChoosing) {
    const simulation = simulateConfirmation(plan, amount ?? 0);
    return (
      <div className="space-y-6">
        <ShortageStep plan={plan} {...simulation} />
        <DialogFooter className={FOOTER_CLASS_NAME}>
          <Button
            variant="ghost"
            disabled={isPending}
            onClick={() => setIsChoosing(false)}
          >
            Voltar
          </Button>
          {simulation.canDistribute ? (
            <>
              <Button
                variant="outline"
                disabled={isPending}
                onClick={() => confirm(false)}
              >
                Não distribuir
              </Button>
              <Button
                className="max-sm:order-first max-sm:!basis-full"
                disabled={isPending}
                onClick={() => confirm(true)}
              >
                Distribuir
              </Button>
            </>
          ) : (
            <Button disabled={isPending} onClick={() => confirm(null)}>
              Confirmar mês
            </Button>
          )}
        </DialogFooter>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-6"
      >
        <FormField
          control={form.control}
          name="amount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Valor guardado</FormLabel>
              <FormControl>
                <MoneyInput
                  placeholder="Digite o valor..."
                  value={field.value ?? ""}
                  onValueChange={({ floatValue }) =>
                    // Com `undefined`, o campo voltaria para o valor inicial.
                    field.onChange(floatValue ?? null)
                  }
                  onBlur={field.onBlur}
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
        <div className="space-y-1 text-sm">
          <p aria-live="polite">
            Ficará faltando para a meta:{" "}
            <span className="font-bold">
              {formatCurrency(
                Math.max(0, sumMoney([progress.missing, -(amount ?? 0)])),
              )}
            </span>
          </p>
          <p className="text-muted-foreground">
            Não guardou nada neste mês? Informe R$ 0,00.
          </p>
        </div>
        <DialogFooter className={FOOTER_CLASS_NAME}>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={isPending}>Confirmar mês</Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

interface ConfirmMonthButtonProps extends Omit<
  ConfirmMonthFormProps,
  "onConfirmed"
> {
  /** Abre o modal. */
  children: ReactNode;
}

const ConfirmMonthButton = ({
  children,
  ...formProps
}: ConfirmMonthButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const { month, planned } = formProps.nextMonth;
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar {formatReferenceMonth(month)}</DialogTitle>
          <DialogDescription>
            O previsto para este mês é {formatCurrency(planned)}
          </DialogDescription>
        </DialogHeader>
        <ConfirmMonthForm {...formProps} onConfirmed={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
};

export default ConfirmMonthButton;
