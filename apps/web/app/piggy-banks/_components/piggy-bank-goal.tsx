import { Progress } from "@/app/_components/ui/progress";
import { formatCurrency } from "@/app/_utils/currency";
import {
  formatDate,
  getPiggyBankProgress,
  getTimeLeft,
  type PiggyBank,
  startOfDay,
} from "@agb-finance/shared";
import { CalendarIcon, type LucideIcon, TargetIcon } from "lucide-react";

const Info = ({ icon: Icon, text }: { icon: LucideIcon; text: string }) => (
  <p className="text-muted-foreground flex items-center gap-2">
    <Icon size={16} className="shrink-0" />
    {text}
  </p>
);

/** Andamento da meta e prazo, ou o aviso de que não há um deles. */
const PiggyBankGoal = ({ piggyBank }: { piggyBank: PiggyBank }) => {
  const { name, targetAmount, endDate } = piggyBank;
  const progress = getPiggyBankProgress(piggyBank);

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
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {!progress && <Info icon={TargetIcon} text="Sem meta" />}
        <Info
          icon={CalendarIcon}
          text={
            endDate
              ? `Prazo: ${formatDate(startOfDay(endDate))} (${getTimeLeft(endDate)})`
              : "Sem prazo"
          }
        />
      </div>
    </div>
  );
};

export default PiggyBankGoal;
