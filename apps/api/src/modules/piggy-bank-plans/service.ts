import {
  calculatePlan,
  getModelObstacle,
  getPlanStartMonths,
  getPlanTotal,
  isCeilingTooLow,
  PIGGY_BANK_PLAN_MODELS,
  type PiggyBank,
  type PiggyBankPlan,
  type PiggyBankPlanForm,
  toPlanGoal,
} from "@finance-ai/shared";
import type {
  PiggyBankPlan as PiggyBankPlanRecord,
  Prisma,
  PrismaClient,
} from "@prisma/client";
import type { AppContext } from "../../app";
import type { AssistantError } from "../../lib/assistant";
import { HttpError } from "../../lib/errors";
import {
  assertIsActive,
  getPiggyBank,
  lockPiggyBank,
} from "../piggy-banks/records";
import { askPlans, type AskedPlan } from "./ask-plans";
import { getTracking, toReais } from "./entries";
import { reserveGeneration } from "./quota";

const serializePlan = (
  {
    id,
    model,
    startMonth,
    endDate,
    monthlyCeiling,
    amounts,
    summary,
    strength,
    caution,
    isSelectable,
    createdAt,
  }: PiggyBankPlanRecord,
  activePlanId: string | null,
): Omit<PiggyBankPlan, "tracking"> => ({
  id,
  model,
  status: id === activePlanId ? "ACTIVE" : isSelectable ? "OPTION" : "OTHER",
  startMonth,
  endDate,
  monthlyCeiling: monthlyCeiling?.toNumber() ?? null,
  amounts: toReais(amounts),
  texts: summary && strength && caution ? { summary, strength, caution } : null,
  createdAt: createdAt.toISOString(),
});

/** Todos os planos de um cofrinho, do mais recente ao mais antigo. */
export const getPlans = async (
  db: Prisma.TransactionClient,
  piggyBank: PiggyBank,
): Promise<PiggyBankPlan[]> => {
  const { activePlanId, plans } = await db.piggyBank.findUniqueOrThrow({
    where: { id: piggyBank.id },
    // O modelo segue a ordem do enum, para os três virem sempre iguais.
    include: { plans: { orderBy: [{ createdAt: "desc" }, { model: "asc" }] } },
  });
  const activePlan = plans.find(({ id }) => id === activePlanId);
  const tracking = activePlan && (await getTracking(db, activePlan, piggyBank));
  return plans.map((plan) => ({
    ...serializePlan(plan, activePlanId),
    tracking: (plan === activePlan && tracking) || null,
  }));
};

/** Confere se dá para gerar ou escolher um plano e devolve o que falta. */
const getTotalToPlan = (piggyBank: PiggyBank) => {
  assertIsActive(piggyBank);
  if (piggyBank.hasActivePlan) {
    throw new HttpError(
      409,
      "Este cofrinho já tem um plano ativo. Exclua antes de criar outro.",
    );
  }
  if (!piggyBank.targetAmount) {
    throw new HttpError(409, "Só cofrinhos com valor de meta têm um plano.");
  }
  const total = getPlanTotal(piggyBank);
  if (total === 0) {
    throw new HttpError(409, "A meta deste cofrinho já foi alcançada.");
  }
  return total;
};

interface GeneratePlansParams extends AppContext {
  userId: string;
  piggyBankId: string;
  form: PiggyBankPlanForm;
  onError: (error: AssistantError) => void;
}

/**
 * Gera um plano de cada modelo que couber no prazo e no teto. O que a IA não
 * entregar certo, ou se ela não puder ser usada, é calculado por código.
 */
export const generatePlans = async ({
  db,
  env,
  userId,
  piggyBankId,
  form,
  onError,
}: GeneratePlansParams) => {
  const total = getTotalToPlan(await getPiggyBank(db, userId, piggyBankId));
  const goal = toPlanGoal(total, form);
  if (isCeilingTooLow(goal)) {
    throw new HttpError(
      409,
      "Guardando o teto todos os meses, a meta não é alcançada nesse prazo.",
    );
  }
  const models = PIGGY_BANK_PLAN_MODELS.filter(
    (model) => getModelObstacle(model, goal) === null,
  );
  if (models.length === 0) {
    throw new HttpError(409, "O valor é baixo demais para esse prazo.");
  }

  const reservation = env.OPENROUTER_API_KEY
    ? await reserveGeneration(db, userId)
    : null;
  let askedPlans = new Map<string, AskedPlan>();
  try {
    if (env.OPENROUTER_API_KEY && reservation) {
      askedPlans = await askPlans({
        apiKey: env.OPENROUTER_API_KEY,
        goal,
        models,
        onError,
      });
    }
    await db.$transaction(async (tx) => {
      // A IA pode demorar, e o cofrinho pode ter mudado nesse meio-tempo.
      getTotalToPlan(await lockPiggyBank(tx, userId, piggyBankId));
      await discardOptions(tx, piggyBankId);
      const createdAt = new Date();
      await tx.piggyBankPlan.createMany({
        data: models.map((model) => {
          const asked = askedPlans.get(model);
          const amounts = asked?.amounts ?? calculatePlan(model, goal)!;
          return {
            ...form,
            ...asked?.texts,
            piggyBankId,
            model,
            amounts: amounts.map(BigInt),
            createdAt,
          };
        }),
      });
    });
  } catch (error) {
    askedPlans.clear();
    throw error;
  } finally {
    // Sem nenhum plano da IA, o uso não conta.
    if (reservation && askedPlans.size === 0) {
      await db.aiPlanGeneration.delete({ where: { id: reservation.id } });
    }
  }
};

/** Deixa os planos que ainda podiam ser escolhidos só para consulta. */
export const discardOptions = (
  tx: Prisma.TransactionClient,
  piggyBankId: string,
) =>
  tx.piggyBankPlan.updateMany({
    where: { piggyBankId, isSelectable: true },
    data: { isSelectable: false },
  });

export const choosePlan = (
  db: PrismaClient,
  userId: string,
  piggyBankId: string,
  planId: string,
) =>
  db.$transaction(async (tx) => {
    const total = getTotalToPlan(await lockPiggyBank(tx, userId, piggyBankId));
    const plan = await tx.piggyBankPlan.findFirst({
      where: { id: planId, piggyBankId },
    });
    if (!plan) throw new HttpError(404, "Plano não encontrado");
    if (!plan.isSelectable) {
      throw new HttpError(409, "Esse plano é só para consulta. Gere outro.");
    }
    const planned = plan.amounts.reduce((sum, amount) => sum + amount, 0n);
    if (planned !== BigInt(total)) {
      throw new HttpError(
        409,
        "O valor que falta para a meta mudou. Gere os planos de novo.",
      );
    }
    if (plan.startMonth < getPlanStartMonths()[0]) {
      throw new HttpError(
        409,
        "O mês de início desse plano já passou. Gere os planos de novo.",
      );
    }
    await discardOptions(tx, piggyBankId);
    await tx.piggyBankPlan.update({
      where: { id: planId },
      data: { chosenAt: new Date() },
    });
    await tx.piggyBank.update({
      where: { id: piggyBankId },
      data: { activePlanId: planId, endDate: plan.endDate },
    });
  });

/** Exclui o plano ativo. Os depósitos e a data final continuam. */
export const deleteActivePlan = (
  db: PrismaClient,
  userId: string,
  piggyBankId: string,
) =>
  db.$transaction(async (tx) => {
    assertIsActive(await lockPiggyBank(tx, userId, piggyBankId));
    const { count } = await tx.piggyBankPlan.deleteMany({
      where: { activeIn: { id: piggyBankId } },
    });
    if (count === 0) {
      throw new HttpError(409, "Este cofrinho não tem um plano ativo.");
    }
  });
