import { Button } from "@/app/_components/ui/button";
import { Card } from "@/app/_components/ui/card";
import { formatCurrency } from "@/app/_utils/currency";
import {
  formatReferenceMonth,
  getPlanProgress,
  getPlanStartMonths,
  type PiggyBankPlan,
  type PiggyBankPlanTracking,
} from "@agb-finance/shared";
import ConfirmMonthButton from "./confirm-month-button";
import DeletePlanButton from "./delete-plan-button";
import { PlanHeader, PlanNotes, PlanStats } from "./plan-card";
import PlanMonthsTable from "./plan-months-table";
import RedoPlanButton from "./redo-plan-button";

interface ActivePlanProps {
  piggyBankId: string;
  plan: PiggyBankPlan & { tracking: PiggyBankPlanTracking };
  isArchived: boolean;
}

/** Acompanhamento do plano em uso: resumo, próximo mês e todos os meses. */
const ActivePlan = ({ piggyBankId, plan, isArchived }: ActivePlanProps) => {
  const progress = getPlanProgress(plan);
  const { months, nextMonth, extras, openAmount, missing } = progress;
  const confirmedCount = months.filter(
    ({ status }) => status === "CONFIRMED",
  ).length;
  const lateCount = months.filter(
    ({ status, month }) =>
      status === "PENDING" && month < getPlanStartMonths()[0],
  ).length;

  const renderNext = () => {
    if (missing === 0) {
      return (
        <p className="text-primary font-bold">
          Meta alcançada!
          {confirmedCount < months.length &&
            " Os meses que sobraram foram dispensados."}
        </p>
      );
    }
    if (!nextMonth) {
      return (
        <>
          <p>
            Todos os meses foram confirmados, e ainda faltam{" "}
            <span className="font-bold">{formatCurrency(missing)}</span> para a
            meta.
          </p>
          {!isArchived && <RedoPlanButton piggyBankId={piggyBankId} />}
        </>
      );
    }
    return (
      <>
        <div className="space-y-1">
          <p>
            Próximo:{" "}
            <span className="font-bold">
              {formatReferenceMonth(nextMonth.month)}
            </span>
            , com {formatCurrency(nextMonth.planned)}
          </p>
          {lateCount > 0 && (
            <p className="text-amber-400">
              {lateCount === 1
                ? "1 mês atrasado"
                : `${lateCount} meses atrasados`}
            </p>
          )}
        </div>
        {!isArchived && (
          <ConfirmMonthButton
            piggyBankId={piggyBankId}
            plan={plan}
            progress={progress}
            nextMonth={nextMonth}
          >
            <Button className="rounded-full font-bold max-sm:w-full">
              Confirmar mês
            </Button>
          </ConfirmMonthButton>
        )}
      </>
    );
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4 text-sm sm:p-6">
        <PlanHeader
          plan={plan}
          actions={
            !isArchived && <DeletePlanButton piggyBankId={piggyBankId} />
          }
        />
        <PlanStats
          className="sm:grid-cols-4"
          stats={[
            {
              label: "Meses confirmados",
              value: `${confirmedCount} de ${months.length}`,
            },
            { label: "Falta para a meta", value: formatCurrency(missing) },
            {
              label: "Extras",
              value: formatCurrency(extras.total),
              hint:
                extras.total > 0
                  ? `${formatCurrency(extras.used)} usados, ${formatCurrency(extras.available)} disponíveis`
                  : undefined,
            },
            { label: "Valor em aberto", value: formatCurrency(openAmount) },
          ]}
        />
        <PlanNotes plan={plan} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          {renderNext()}
        </div>
      </Card>
      <PlanMonthsTable
        piggyBankId={piggyBankId}
        plan={plan}
        progress={progress}
        isArchived={isArchived}
      />
      {confirmedCount > 0 && (
        <p className="text-muted-foreground text-sm">
          Para corrigir um mês, edite ou exclua o depósito dele no histórico. O
          plano é recalculado.
        </p>
      )}
    </div>
  );
};

export default ActivePlan;
