import StatusBadge from "@/app/_components/status-badge";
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
  startOfDay,
  TransactionType,
} from "@finance-ai/shared";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import PayInvoiceButton from "./pay-invoice-button";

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
  const { paidTotal, openTotal, payments } = invoice;
  const isPaid = paidTotal > 0 && openTotal === 0;
  const badge = STATUS_BADGES[status];
  const getHref = (months: number) =>
    `/credit-cards?card=${creditCard.id}&month=${addMonths(month, months)}`;

  return (
    <Card className="space-y-4 p-6">
      <div className="flex items-center justify-between">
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
            {isPaid && <StatusBadge type={TransactionType.EXPENSE} isSettled />}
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
        <div className="flex items-center gap-8 text-right">
          <div className="space-y-1">
            <p className="text-muted-foreground text-sm">Total da fatura</p>
            <p className="text-3xl font-bold">{formatCurrency(total)}</p>
          </div>
          {payments.length > 0 && (
            <div className="space-y-1">
              <p className="text-muted-foreground text-sm">Em aberto</p>
              <p className="text-3xl font-bold">{formatCurrency(openTotal)}</p>
            </div>
          )}
          {status !== InvoiceStatus.FUTURE && openTotal > 0 && (
            <PayInvoiceButton creditCardId={creditCard.id} invoice={invoice} />
          )}
        </div>
      </div>
      {payments.length > 0 && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t px-3 pt-4 text-sm">
          <p className="text-muted-foreground">
            Pago: {formatCurrency(paidTotal)}
          </p>
          {payments.map(({ id, amount, date }) => (
            <p key={id}>
              {formatDate(startOfDay(date))} · {formatCurrency(amount)}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
};

export default InvoiceSummary;
