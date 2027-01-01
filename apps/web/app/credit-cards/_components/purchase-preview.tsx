import { formatCurrency } from "@/app/_utils/currency";
import {
  addMonths,
  type CreditCard,
  dateStringSchema,
  formatReferenceMonth,
  getInstallmentAmounts,
  getInvoiceMonth,
  getOpenInvoiceMonth,
  MAX_INSTALLMENTS,
  PurchaseAmountType,
  type PurchaseForm,
} from "@agb-finance/shared";

interface PurchasePreviewProps {
  /** O que já foi preenchido no formulário. */
  purchase: Partial<PurchaseForm>;
  creditCard?: CreditCard;
}

/** Mostra em quais faturas a compra vai entrar e com que valores. */
const PurchasePreview = ({ purchase, creditCard }: PurchasePreviewProps) => {
  const { amount, amountType, installments, date } = purchase;
  if (
    !creditCard ||
    !amount ||
    !amountType ||
    !installments ||
    !Number.isInteger(installments) ||
    installments < 1 ||
    installments > MAX_INSTALLMENTS ||
    !dateStringSchema.safeParse(date).success
  ) {
    return null;
  }

  const firstInvoice = getInvoiceMonth(date!, creditCard);
  const openInvoice = getOpenInvoiceMonth(creditCard);
  const lastInvoice = addMonths(firstInvoice, installments - 1);
  const amounts = getInstallmentAmounts({ amount, amountType, installments });
  const [first, second] = amounts;
  const values =
    second === undefined || first === second
      ? `${installments}x de ${formatCurrency(first!)}`
      : `1ª parcela de ${formatCurrency(first!)} e ${installments - 1}x de ${formatCurrency(second)}`;

  return (
    <div className="text-muted-foreground space-y-2 text-sm">
      <p>
        {installments === 1
          ? `Entra na fatura de ${formatReferenceMonth(firstInvoice)}.`
          : `${values}, da fatura de ${formatReferenceMonth(firstInvoice)} até a de ${formatReferenceMonth(lastInvoice)}.`}
        {installments > 1 &&
          amountType === PurchaseAmountType.INSTALLMENT &&
          ` Total: ${formatCurrency(amount * installments)}.`}
      </p>
      {firstInvoice < openInvoice && (
        <p className="text-danger">
          A fatura de {formatReferenceMonth(firstInvoice)} já fechou. O que
          entrar em faturas fechadas não poderá mais ser editado nem excluído.
        </p>
      )}
    </div>
  );
};

export default PurchasePreview;
