"use client";

import { generatePiggyBankPlans } from "@/app/_actions/piggy-banks";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/_components/ui/select";
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import {
  AI_PLANS_PER_CYCLE,
  type AiPlanQuota,
  countMonths,
  formatDate,
  formatDateTime,
  formatReferenceMonth,
  getModelObstacle,
  getPlanEndDate,
  getPlanStartMonths,
  getPlanTotal,
  getToday,
  isCeilingTooLow,
  MAX_PLAN_MONTHS,
  PIGGY_BANK_PLAN_MODEL_LABELS,
  PIGGY_BANK_PLAN_MODELS,
  type PiggyBank,
  type PiggyBankPlanForm,
  piggyBankPlanFormSchema,
  startOfDay,
  toPlanGoal,
} from "@agb-finance/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarRangeIcon, Loader2Icon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

const DEFAULT_MONTHS = 12;
const DEADLINE_OPTIONS = [
  { isInMonths: false, label: "Data máxima" },
  { isInMonths: true, label: "Quantidade de meses" },
];

const getQuotaMessage = (quota: AiPlanQuota | null) => {
  if (!quota) {
    return "A IA não está configurada, então os valores serão calculados pelo app.";
  }
  const { remaining, renewsAt } = quota;
  if (!renewsAt) {
    return `Você pode gerar planos com IA ${AI_PLANS_PER_CYCLE} vezes por semana.`;
  }
  const renewal = formatDateTime(renewsAt);
  return remaining > 0
    ? `Você ainda pode gerar com IA ${remaining} ${remaining === 1 ? "vez" : "vezes"} até ${renewal}.`
    : `Você já usou a IA ${AI_PLANS_PER_CYCLE} vezes nesta semana. Até ${renewal}, os valores serão calculados pelo app, sem os textos.`;
};

interface GeneratePlansFormProps {
  piggyBank: PiggyBank;
  quota: AiPlanQuota | null;
  onGenerated: () => void;
}

const GeneratePlansForm = ({
  piggyBank,
  quota,
  onGenerated,
}: GeneratePlansFormProps) => {
  const total = getPlanTotal(piggyBank);
  const startMonths = getPlanStartMonths();
  const currentEndDate =
    piggyBank.endDate && piggyBank.endDate >= getToday()
      ? piggyBank.endDate
      : null;
  const [isInMonths, setIsInMonths] = useState(!currentEndDate);
  const [months, setMonths] = useState(String(DEFAULT_MONTHS));

  const form = useForm<PiggyBankPlanForm>({
    resolver: zodResolver(
      piggyBankPlanFormSchema.refine(
        (data) => !isCeilingTooLow(toPlanGoal(total, data)),
        {
          path: ["monthlyCeiling"],
          error: "Guardando esse valor todos os meses, a meta não é alcançada.",
        },
      ),
    ),
    defaultValues: {
      startMonth: startMonths[0],
      endDate: currentEndDate ?? getPlanEndDate(startMonths[0], DEFAULT_MONTHS),
      monthlyCeiling: null,
    },
  });
  const { isSubmitting, isSubmitted } = form.formState;

  /** O prazo em meses é só outra forma de informar a data máxima. */
  const updateEndDate = (startMonth: string, newMonths: string) => {
    const count = Number(newMonths);
    const isValid =
      Number.isInteger(count) && count >= 1 && count <= MAX_PLAN_MONTHS;
    form.setValue("endDate", isValid ? getPlanEndDate(startMonth, count) : "", {
      shouldValidate: isSubmitted,
    });
  };

  const handleDeadlineChange = (newIsInMonths: boolean) => {
    const { startMonth, endDate } = form.getValues();
    if (newIsInMonths && !isInMonths) {
      const count = endDate && countMonths(startMonth, endDate.slice(0, 7));
      const newMonths = String(count && count > 0 ? count : DEFAULT_MONTHS);
      setMonths(newMonths);
      updateEndDate(startMonth, newMonths);
    }
    setIsInMonths(newIsInMonths);
  };

  const { data: values } = piggyBankPlanFormSchema.safeParse(form.watch());
  const goal = values && toPlanGoal(total, values);
  const obstacles =
    goal && !isCeilingTooLow(goal)
      ? PIGGY_BANK_PLAN_MODELS.flatMap((model) => {
          const obstacle = getModelObstacle(model, goal);
          return obstacle ? [{ model, obstacle }] : [];
        })
      : [];

  const onSubmit = async (data: PiggyBankPlanForm) => {
    const isGenerated = await runAction(
      () => generatePiggyBankPlans(piggyBank.id, data),
      {
        success: "Planos gerados com sucesso!",
        error: "Erro ao gerar os planos.",
      },
    );
    if (isGenerated) onGenerated();
  };

  return (
    <Form {...form}>
      <form
        // As mensagens do navegador não seguem as do app.
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-6"
      >
        <div className="grid grid-cols-2 gap-3">
          {DEADLINE_OPTIONS.map((option) => (
            <Button
              key={option.label}
              type="button"
              variant="outline"
              aria-pressed={isInMonths === option.isInMonths}
              className="aria-pressed:border-primary aria-pressed:text-primary h-auto min-h-10 whitespace-normal"
              onClick={() => handleDeadlineChange(option.isInMonths)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <div className="grid items-start gap-6 sm:grid-cols-2 sm:gap-4">
          <FormField
            key={String(isInMonths)}
            control={form.control}
            name="endDate"
            render={({ field, fieldState }) => (
              <FormItem>
                <FormLabel>
                  {isInMonths ? "Quantidade de meses" : "Data máxima"}
                </FormLabel>
                <FormControl>
                  {isInMonths ? (
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_PLAN_MONTHS}
                      ref={field.ref}
                      value={months}
                      onChange={({ target }) => {
                        setMonths(target.value);
                        updateEndDate(
                          form.getValues("startMonth"),
                          target.value,
                        );
                      }}
                    />
                  ) : (
                    <Input
                      type="date"
                      className="[color-scheme:dark]"
                      min={getToday()}
                      {...field}
                    />
                  )}
                </FormControl>
                {isInMonths && fieldState.error ? (
                  <p className="text-destructive text-sm font-medium">
                    Informe de 1 a {MAX_PLAN_MONTHS} meses.
                  </p>
                ) : (
                  <FormMessage />
                )}
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="startMonth"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Começar em</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={(startMonth) => {
                    field.onChange(startMonth);
                    if (isInMonths) updateEndDate(startMonth, months);
                  }}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {startMonths.map((month) => (
                      <SelectItem key={month} value={month}>
                        {formatReferenceMonth(month)}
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
          name="monthlyCeiling"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Teto mensal (opcional)</FormLabel>
              <FormControl>
                <MoneyInput
                  placeholder="Máximo por mês..."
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
        <div className="text-muted-foreground space-y-2 text-sm">
          <p aria-live="polite">
            Para planejar:{" "}
            <span className="text-foreground font-bold">
              {formatCurrency(total / 100)}
            </span>
            {goal &&
              values &&
              ` em ${goal.months} ${goal.months === 1 ? "mês" : "meses"}, até ${formatDate(startOfDay(values.endDate))}`}
          </p>
          {obstacles.map(({ model, obstacle }) => (
            <p key={model}>
              Sem o modelo {PIGGY_BANK_PLAN_MODEL_LABELS[model]}: {obstacle}.
            </p>
          ))}
          <p>{getQuotaMessage(quota)}</p>
        </div>
        <DialogFooter className="flex-row justify-end max-sm:[&>button]:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={isSubmitting}>
            {isSubmitting && <Loader2Icon className="animate-spin" />}
            {isSubmitting ? "Gerando..." : "Gerar planos"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

interface GeneratePlansButtonProps {
  piggyBank: PiggyBank;
  quota: AiPlanQuota | null;
  /** Se já há planos para comparar. */
  isRetry: boolean;
  /** Abre junto com a página, ao vir do cadastro. */
  defaultOpen: boolean;
}

const GeneratePlansButton = ({
  piggyBank,
  quota,
  isRetry,
  defaultOpen,
}: GeneratePlansButtonProps) => {
  const { replace } = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(defaultOpen);

  const handleOpenChange = (newIsOpen: boolean) => {
    setIsOpen(newIsOpen);
    // Sem isso, recarregar a página abriria o formulário de novo.
    if (!newIsOpen && defaultOpen) replace(pathname, { scroll: false });
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant={isRetry ? "outline" : "default"}
          className="rounded-full font-bold"
        >
          {isRetry ? "Gerar novamente" : "Gerar plano"}
          <CalendarRangeIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gerar plano mensal</DialogTitle>
          <DialogDescription>
            Você recebe até três modelos para comparar e escolhe um
          </DialogDescription>
        </DialogHeader>
        <GeneratePlansForm
          piggyBank={piggyBank}
          quota={quota}
          onGenerated={() => handleOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
};

export default GeneratePlansButton;
