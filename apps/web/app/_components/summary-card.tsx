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
    <Card className="flex items-center justify-between font-bold md:block">
      <CardHeader className="flex-row items-center gap-4 p-4 md:p-6">
        {icon}
        <p className="text-muted-foreground">{title}</p>
      </CardHeader>
      <CardContent className="space-y-1 p-4 text-right md:p-6 md:pt-0 md:text-left">
        <p className="text-xl font-bold md:text-2xl">
          {formatCurrency(amount)}
        </p>
        {detail && (
          <p className="text-muted-foreground text-sm font-normal">{detail}</p>
        )}
      </CardContent>
    </Card>
  );
};

export default SummaryCard;
