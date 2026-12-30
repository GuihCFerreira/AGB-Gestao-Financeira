import { Card, CardContent, CardHeader } from "@/app/_components/ui/card";
import { formatCurrency } from "@/app/_utils/currency";
import { ReactNode } from "react";

interface SummaryCardProps {
  icon: ReactNode;
  title: string;
  amount: number;
  detail?: string;
}

const SummaryCard = ({ icon, title, amount, detail }: SummaryCardProps) => {
  return (
    <Card className="font-bold">
      <CardHeader className="flex-row items-center gap-4">
        {icon}
        <p className="text-muted-foreground">{title}</p>
      </CardHeader>
      <CardContent className="space-y-1">
        <p className="text-2xl font-bold">{formatCurrency(amount)}</p>
        {detail && (
          <p className="text-muted-foreground text-sm font-normal">{detail}</p>
        )}
      </CardContent>
    </Card>
  );
};

export default SummaryCard;
