import { Badge } from "@/app/_components/ui/badge";
import { Button } from "@/app/_components/ui/button";
import { Card } from "@/app/_components/ui/card";
import { formatCurrency } from "@/app/_utils/currency";
import {
  addMonths,
  type CreditCard,
  formatDate,
  formatReferenceMonth,
  type Invoice,
  InvoiceStatus,
} from "@finance-ai/shared";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";

const STATUS_BADGES = {
  [InvoiceStatus.CLOSED]: {
    label: "Fechada",
    className: "bg-danger text-danger bg-opacity-10",
  },
  [InvoiceStatus.OPEN]: {
    label: "Aberta",
    className: "bg-muted text-primary",
  },
  [InvoiceStatus.FUTURE]: {
    label: "Futura",
    className: "bg-muted text-muted-foreground",
  },
};

interface InvoiceSummaryProps {
  creditCard: CreditCard;
  invoice: Invoice;
}

const InvoiceSummary = ({ creditCard, invoice }: InvoiceSummaryProps) => {
  const { status, month, closingDate, dueDate, total } = invoice;
  const badge = STATUS_BADGES[status];
  const getHref = (months: number) =>
    `/credit-cards?card=${creditCard.id}&month=${addMonths(month, months)}`;

  return (
    <Card className="flex items-center justify-between p-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild>
            <Link href={getHref(-1)} aria-label="Fatura anterior">
              <ChevronLeftIcon />
            </Link>
          </Button>
          <h2 className="w-52 text-center text-lg font-bold first-letter:uppercase">
            {formatReferenceMonth(month)}
          </h2>
          <Button variant="ghost" size="icon" asChild>
            <Link href={getHref(1)} aria-label="Próxima fatura">
              <ChevronRightIcon />
            </Link>
          </Button>
          <Badge className={`pointer-events-none ${badge.className}`}>
            {badge.label}
          </Badge>
          {status !== InvoiceStatus.OPEN && (
            <Button variant="link" asChild>
              <Link href={`/credit-cards?card=${creditCard.id}`}>
                Ir para a fatura aberta
              </Link>
            </Button>
          )}
        </div>
        <p className="text-muted-foreground px-3 text-sm">
          {status === InvoiceStatus.CLOSED ? "Fechou" : "Fecha"} em{" "}
          {formatDate(closingDate)} · Vence em {formatDate(dueDate)}
        </p>
      </div>
      <div className="space-y-1 text-right">
        <p className="text-muted-foreground text-sm">Total da fatura</p>
        <p className="text-3xl font-bold">{formatCurrency(total)}</p>
      </div>
    </Card>
  );
};

export default InvoiceSummary;
