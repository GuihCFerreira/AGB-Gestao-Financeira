import type { ScopeOption } from "@/app/_components/scope-dialog";
import { type InvoicePurchase, PurchaseScope } from "@agb-finance/shared";

export const getPurchaseScopeOptions = (
  { hasNext }: InvoicePurchase,
  changesInvoices = false,
): ScopeOption<PurchaseScope>[] => {
  const getNextDisabledReason = () => {
    if (!hasNext) return "Não há parcelas depois da fatura aberta.";
    if (changesInvoices) {
      return "A data, o cartão e o número de parcelas só podem mudar em todas.";
    }
  };
  return [
    { scope: PurchaseScope.ALL, label: "Todas as parcelas" },
    {
      scope: PurchaseScope.NEXT,
      label: "Só as futuras, depois da fatura aberta",
      disabledReason: getNextDisabledReason(),
    },
  ];
};
