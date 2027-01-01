import { Badge } from "@/app/_components/ui/badge";
import { getPiggyBankProgress, type PiggyBank } from "@agb-finance/shared";

const PiggyBankBadge = ({ piggyBank }: { piggyBank: PiggyBank }) => {
  const isCompleted = getPiggyBankProgress(piggyBank)?.isCompleted;
  if (!piggyBank.isArchived && !isCompleted) return null;
  return (
    <div className="flex shrink-0 flex-wrap justify-end gap-1">
      {isCompleted && (
        <Badge variant="outline" className="text-primary pointer-events-none">
          Concluído
        </Badge>
      )}
      {piggyBank.isArchived && (
        <Badge
          variant="outline"
          className="text-muted-foreground pointer-events-none"
        >
          Arquivado
        </Badge>
      )}
    </div>
  );
};

export default PiggyBankBadge;
