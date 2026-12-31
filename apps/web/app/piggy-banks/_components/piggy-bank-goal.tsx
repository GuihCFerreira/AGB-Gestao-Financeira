import { Progress } from "@/app/_components/ui/progress";
import { formatCurrency } from "@/app/_utils/currency";
import {
  formatDate,
  getPiggyBankProgress,
  getTimeLeft,
  type PiggyBank,
  startOfDay,
} from "@finance-ai/shared";

/** Andamento da meta e prazo, quando houver. */
const PiggyBankGoal = ({ piggyBank }: { piggyBank: PiggyBank }) => {
  const { name, targetAmount, endDate } = piggyBank;
  const progress = getPiggyBankProgress(piggyBank);
  if (!progress && !endDate) return null;

  return (
    <div className="space-y-3 text-sm">
      {progress && targetAmount && (
        <div className="space-y-2">
          <div className="flex flex-wrap justify-between gap-x-3">
            <p className="font-bold">{progress.percentage}% da meta</p>
            <p className="text-muted-foreground">
              {progress.missing > 0
                ? `Faltam ${formatCurrency(progress.missing)} de ${formatCurrency(targetAmount)}`
                : `Meta de ${formatCurrency(targetAmount)}`}
            </p>
          </div>
          <Progress
            value={Math.min(progress.percentage, 100)}
            aria-label={`Meta de ${name}`}
          />
        </div>
      )}
      {endDate && (
        <p className="text-muted-foreground">
          Prazo: {formatDate(startOfDay(endDate))} ({getTimeLeft(endDate)})
        </p>
      )}
    </div>
  );
};

export default PiggyBankGoal;
