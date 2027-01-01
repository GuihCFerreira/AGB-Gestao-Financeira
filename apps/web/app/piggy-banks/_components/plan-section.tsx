import {
  getModelObstacle,
  getPlanTotal,
  PIGGY_BANK_PLAN_MODEL_LABELS,
  PIGGY_BANK_PLAN_MODELS,
  type PiggyBankDetails,
  type PiggyBankPlan,
  sumMoney,
  toCents,
  toPlanGoal,
} from "@agb-finance/shared";
import ActivePlan from "./active-plan";
import ChoosePlanButton from "./choose-plan-button";
import GeneratePlansButton from "./generate-plans-button";
import PlanCard from "./plan-card";

const GRID_CLASS_NAME = "grid gap-3 md:gap-6 lg:grid-cols-3";

/** Por que algum dos três modelos ficou de fora da última geração. */
const getMissingModels = (options: PiggyBankPlan[]) => {
  const [option] = options;
  if (!option) return [];
  const goal = toPlanGoal(toCents(sumMoney(option.amounts)), option);
  return PIGGY_BANK_PLAN_MODELS.flatMap((model) => {
    const obstacle = getModelObstacle(model, goal);
    return obstacle
      ? [`${PIGGY_BANK_PLAN_MODEL_LABELS[model]}: ${obstacle}.`]
      : [];
  });
};

interface PlanSectionProps {
  piggyBank: PiggyBankDetails;
  /** Já abre o formulário para gerar. */
  isGenerating: boolean;
}

/** Plano mensal de um cofrinho com meta: gerar, comparar, escolher e excluir. */
const PlanSection = ({ piggyBank, isGenerating }: PlanSectionProps) => {
  const { id, isArchived, plans, planQuota } = piggyBank;
  const total = getPlanTotal(piggyBank);
  const activePlan = plans.find(({ status }) => status === "ACTIVE");
  const canGenerate = !activePlan && !isArchived && total > 0;
  if (!canGenerate && plans.length === 0) return null;

  const options = plans.filter(({ status }) => status === "OPTION");
  const others = plans.filter(({ status }) => status === "OTHER");
  const isOutdated = options.some(
    ({ amounts }) => toCents(sumMoney(amounts)) !== total,
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Plano mensal</h2>
        {canGenerate && (
          <GeneratePlansButton
            // Remonta ao gerar, para o formulário partir dos dados novos, e ao
            // chegar pelo "Refazer plano", para já abrir.
            key={`${isGenerating}-${options[0]?.id}`}
            piggyBank={piggyBank}
            quota={planQuota}
            isRetry={options.length > 0}
            defaultOpen={isGenerating && options.length === 0}
          />
        )}
      </div>
      {activePlan?.tracking && (
        <ActivePlan
          piggyBankId={id}
          plan={{ ...activePlan, tracking: activePlan.tracking }}
          isArchived={isArchived}
        />
      )}
      {canGenerate && options.length === 0 && (
        <p className="text-muted-foreground rounded-md border p-8 text-center text-sm">
          Nenhum plano ativo. Gere um para saber quanto guardar em cada mês até
          a meta.
        </p>
      )}
      {options.length > 0 && (
        <>
          {isOutdated ? (
            <p className="text-sm text-amber-400">
              O valor que falta para a meta mudou. Gere os planos de novo para
              escolher um.
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              Compare e escolha um. Nada muda no cofrinho antes disso.
            </p>
          )}
          <div className={GRID_CLASS_NAME}>
            {options.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                footer={
                  canGenerate && (
                    <ChoosePlanButton
                      piggyBankId={id}
                      plan={plan}
                      disabled={isOutdated}
                    />
                  )
                }
              />
            ))}
          </div>
          {getMissingModels(options).map((message) => (
            <p key={message} className="text-muted-foreground text-sm">
              {message}
            </p>
          ))}
        </>
      )}
      {others.length > 0 && (
        <details className="space-y-4">
          <summary className="text-muted-foreground cursor-pointer text-sm font-bold">
            Outros planos gerados ({others.length})
          </summary>
          <div className={GRID_CLASS_NAME}>
            {others.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        </details>
      )}
    </section>
  );
};

export default PlanSection;
