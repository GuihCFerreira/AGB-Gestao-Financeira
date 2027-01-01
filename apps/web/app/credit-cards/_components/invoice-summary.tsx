import MonthNavigation from "@/app/_components/month-navigation";
import StatusBadge from "@/app/_components/status-badge";
import { Badge } from "@/app/_components/ui/badge";
import { Button } from "@/app/_components/ui/button";
import { Card } from "@/app/_components/ui/card";
import { formatCurrency } from "@/app/_utils/currency";
import {
  addMonths,
  type CreditCard,
  formatDate,
  type Invoice,
  InvoiceStatus,
  startOfDay,
  TransactionType,
} from "@agb-finance/shared";
import Link from "next/link";
import PayInvoiceButton from "./pay-invoice-button";
import UndoPaymentButton from "./undo-payment-button";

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
    <Card className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <MonthNavigation
              month={month}
              previous={{ href: getHref(-1), label: "Fatura anterior" }}
              next={{ href: getHref(1), label: "Próxima fatura" }}
            />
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
          <p className="text-muted-foreground text-sm sm:px-3">
            {status === InvoiceStatus.CLOSED ? "Fechou" : "Fecha"} em{" "}
            {formatDate(closingDate)} · Vence em {formatDate(dueDate)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 sm:gap-x-8 sm:px-3 xl:px-0 xl:text-right">
          <div className="space-y-1">
            <p className="text-muted-foreground text-sm">Total da fatura</p>
            <p className="text-xl font-bold sm:text-3xl">
              {formatCurrency(total)}
            </p>
          </div>
          {payments.length > 0 && (
            <div className="space-y-1">
              <p className="text-muted-foreground text-sm">Em aberto</p>
              <p className="text-xl font-bold sm:text-3xl">
                {formatCurrency(openTotal)}
              </p>
            </div>
          )}
          {status !== InvoiceStatus.FUTURE && openTotal > 0 && (
            <PayInvoiceButton creditCardId={creditCard.id} invoice={invoice} />
          )}
        </div>
      </div>
      {payments.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t pt-4 text-sm sm:px-3">
          <p className="text-muted-foreground">
            Pago: {formatCurrency(paidTotal)}
          </p>
          {payments.map((payment) => (
            <div key={payment.id} className="flex items-center gap-1">
              <p>
                {formatDate(startOfDay(payment.date))} ·{" "}
                {formatCurrency(payment.amount)}
              </p>
              <UndoPaymentButton
                creditCardId={creditCard.id}
                month={month}
                payment={payment}
              />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

export default InvoiceSummary;
