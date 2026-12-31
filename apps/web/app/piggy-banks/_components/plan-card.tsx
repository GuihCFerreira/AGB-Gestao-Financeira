import { Badge } from "@/app/_components/ui/badge";
import { Card } from "@/app/_components/ui/card";
import { cn } from "@/app/_lib/utils";
import { formatCurrency } from "@/app/_utils/currency";
import {
  addMonths,
  formatDate,
  formatReferenceMonth,
  PIGGY_BANK_PLAN_MODEL_LABELS,
  type PiggyBankPlan,
  startOfDay,
  sumMoney,
} from "@finance-ai/shared";
import type { ReactNode } from "react";

interface PlanCardProps {
  plan: PiggyBankPlan;
  /** Botões ao lado do título. */
  actions?: ReactNode;
  footer?: ReactNode;
  /** Ocupa a largura toda, com os meses em colunas. */
  isWide?: boolean;
}

/** Valores e textos de um plano. */
const PlanCard = ({ plan, actions, footer, isWide }: PlanCardProps) => {
  const { model, startMonth, endDate, monthlyCeiling, amounts, texts } = plan;
  const totals = [
    ["Total", formatCurrency(sumMoney(amounts))],
    ["Prazo", `${amounts.length} ${amounts.length === 1 ? "mês" : "meses"}`],
    ["Menor mês", formatCurrency(Math.min(...amounts))],
    ["Maior mês", formatCurrency(Math.max(...amounts))],
  ];
  const notes = texts && [
    ["Ponto positivo", texts.strength],
    ["Ponto de atenção", texts.caution],
  ];

  return (
    <Card className="flex h-full flex-col gap-4 p-4 text-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <h3 className="text-base font-bold">
            {PIGGY_BANK_PLAN_MODEL_LABELS[model]}
          </h3>
          <Badge
            variant="outline"
            className={cn(
              "pointer-events-none",
              texts ? "text-primary" : "text-muted-foreground",
            )}
          >
            {texts ? "Gerado com IA" : "Calculado pelo app"}
          </Badge>
        </div>
        {actions}
      </div>
      <dl className={cn("grid grid-cols-2 gap-3", isWide && "sm:grid-cols-4")}>
        {totals.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground">
        Até {formatDate(startOfDay(endDate))}
        {monthlyCeiling !== null &&
          `, com teto de ${formatCurrency(monthlyCeiling)} por mês`}
      </p>
      {texts && notes && (
        <div className="space-y-2">
          <p>{texts.summary}</p>
          {notes.map(([label, text]) => (
            <p key={label}>
              <span className="font-bold">{label}:</span> {text}
            </p>
          ))}
        </div>
      )}
      <ol
        aria-label="Valor de cada mês"
        // Cabem doze meses sem rolar.
        tabIndex={amounts.length > 12 ? 0 : undefined}
        className={cn(
          "max-h-[22rem] overflow-y-auto border-t pt-2",
          isWide && "grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3",
        )}
      >
        {amounts.map((amount, index) => {
          const month = addMonths(startMonth, index);
          return (
            <li key={month} className="flex justify-between gap-3 py-1">
              <span className="text-muted-foreground first-letter:uppercase">
                {formatReferenceMonth(month)}
              </span>
              <span className="font-bold">{formatCurrency(amount)}</span>
            </li>
          );
        })}
      </ol>
      {footer && <div className="mt-auto">{footer}</div>}
    </Card>
  );
};

export default PlanCard;
