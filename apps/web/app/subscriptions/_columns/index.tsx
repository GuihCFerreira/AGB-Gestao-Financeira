import { TRANSACTION_CATEGORY_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  getLastChargeDate,
  type Subscription,
} from "@finance-ai/shared";
import { ColumnDef } from "@tanstack/react-table";
import SubscriptionActions from "../_components/subscription-actions";
import SubscriptionStatus from "../_components/subscription-status";

/** Nome do cartão em que a assinatura é lançada, se for em um. */
export const getChargeMethod = (
  { chargeToCreditCard, creditCardId }: Subscription,
  creditCards: CreditCard[],
) =>
  chargeToCreditCard
    ? (creditCards.find(({ id }) => id === creditCardId)?.name ??
      "Cartão de crédito")
    : "Fora do cartão";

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
      getChargeMethod(subscription, creditCards),
  },
  {
    accessorKey: "canceledAt",
    header: "Status",
    cell: ({ row: { original: subscription } }) => (
      <SubscriptionStatus subscription={subscription} />
    ),
  },
  {
    accessorKey: "actions",
    header: "",
    cell: ({ row: { original: subscription } }) => (
      <SubscriptionActions
        subscription={subscription}
        creditCards={creditCards}
      />
    ),
  },
];
