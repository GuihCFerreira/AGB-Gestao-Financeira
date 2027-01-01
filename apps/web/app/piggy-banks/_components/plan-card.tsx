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
} from "@agb-finance/shared";
import type { ReactNode } from "react";

/** Modelo do plano e de onde vieram os valores. */
export const PlanHeader = ({
  plan: { model, texts },
  actions,
}: {
  plan: PiggyBankPlan;
  actions?: ReactNode;
}) => (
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
);

interface PlanStatsProps {
  stats: { label: string; value: string; hint?: string }[];
  className?: string;
}

export const PlanStats = ({ stats, className }: PlanStatsProps) => (
  <dl className={cn("grid grid-cols-2 gap-3", className)}>
    {stats.map(({ label, value, hint }) => (
      <div key={label}>
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="font-bold">{value}</dd>
        {hint && <dd className="text-muted-foreground text-xs">{hint}</dd>}
      </div>
    ))}
  </dl>
);

/** Prazo, teto e textos da IA. */
export const PlanNotes = ({
  plan: { endDate, monthlyCeiling, texts },
}: {
  plan: PiggyBankPlan;
}) => (
  <div className="space-y-2">
    <p className="text-muted-foreground">
      Até {formatDate(startOfDay(endDate))}
      {monthlyCeiling !== null &&
        `, com teto de ${formatCurrency(monthlyCeiling)} por mês`}
    </p>
    {texts && (
      <>
        <p>{texts.summary}</p>
        <p>
          <span className="font-bold">Ponto positivo:</span> {texts.strength}
        </p>
        <p>
          <span className="font-bold">Ponto de atenção:</span> {texts.caution}
        </p>
      </>
    )}
  </div>
);

interface PlanCardProps {
  plan: PiggyBankPlan;
  footer?: ReactNode;
}

/** Um plano para comparar ou consultar, com o valor de cada mês. */
const PlanCard = ({ plan, footer }: PlanCardProps) => {
  const { startMonth, amounts } = plan;
  return (
    <Card className="flex h-full flex-col gap-4 p-4 text-sm sm:p-6">
      <PlanHeader plan={plan} />
      <PlanStats
        stats={[
          { label: "Total", value: formatCurrency(sumMoney(amounts)) },
          {
            label: "Prazo",
            value: `${amounts.length} ${amounts.length === 1 ? "mês" : "meses"}`,
          },
          { label: "Menor mês", value: formatCurrency(Math.min(...amounts)) },
          { label: "Maior mês", value: formatCurrency(Math.max(...amounts)) },
        ]}
      />
      <PlanNotes plan={plan} />
      <ol
        aria-label="Valor de cada mês"
        // Cabem doze meses sem rolar.
        tabIndex={amounts.length > 12 ? 0 : undefined}
        className="max-h-[22rem] overflow-y-auto border-t pt-2"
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
