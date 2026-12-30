import { Badge } from "@/app/_components/ui/badge";
import { TRANSACTION_CATEGORY_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  getLastChargeDate,
  type Subscription,
} from "@finance-ai/shared";
import { ColumnDef } from "@tanstack/react-table";
import CancelSubscriptionButton from "../_components/cancel-subscription-button";
import EditSubscriptionButton from "../_components/edit-subscription-button";

export const getSubscriptionColumns = (
  creditCards: CreditCard[],
): ColumnDef<Subscription>[] => [
  {
    accessorKey: "name",
    header: "Nome",
  },
  {
    accessorKey: "amount",
    header: "Valor",
    cell: ({ row: { original: subscription } }) =>
      formatCurrency(subscription.amount),
  },
  {
    accessorKey: "day",
    header: "Dia da cobrança",
  },
  {
    accessorKey: "endDate",
    header: "Última cobrança",
    cell: ({ row: { original: subscription } }) => {
      const lastChargeDate = getLastChargeDate(subscription);
      return lastChargeDate ? formatDate(lastChargeDate) : "Sem data";
    },
  },
  {
    accessorKey: "category",
    header: "Categoria",
    cell: ({ row: { original: subscription } }) =>
      TRANSACTION_CATEGORY_LABELS[subscription.category],
  },
  {
    accessorKey: "chargeToCreditCard",
    header: "Forma de lançamento",
    cell: ({ row: { original: subscription } }) =>
      subscription.chargeToCreditCard
        ? (creditCards.find(({ id }) => id === subscription.creditCardId)
            ?.name ?? "Cartão de crédito")
        : "Fora do cartão",
  },
  {
    accessorKey: "canceledAt",
    header: "Status",
    cell: ({ row: { original: subscription } }) =>
      subscription.canceledAt || subscription.isEnded ? (
        <Badge variant="outline" className="text-muted-foreground">
          {subscription.canceledAt ? "Cancelada" : "Encerrada"}
        </Badge>
      ) : (
        <Badge className="bg-muted text-primary hover:bg-muted">Ativa</Badge>
      ),
  },
  {
    accessorKey: "actions",
    header: "",
    cell: ({ row: { original: subscription } }) =>
      !subscription.canceledAt && (
        <div className="space-x-1">
          <EditSubscriptionButton
            subscription={subscription}
            creditCards={creditCards}
          />
          {!subscription.isEnded && (
            <CancelSubscriptionButton subscription={subscription} />
          )}
        </div>
      ),
  },
];
