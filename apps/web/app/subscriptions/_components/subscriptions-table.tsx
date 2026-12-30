"use client";

import DataCard from "@/app/_components/data-card";
import { DataTable } from "@/app/_components/ui/data-table";
import { TRANSACTION_CATEGORY_LABELS } from "@/app/_constants/transactions";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type CreditCard,
  formatDate,
  getLastChargeDate,
  type Subscription,
} from "@finance-ai/shared";
import { useMemo } from "react";
import { getChargeMethod, getSubscriptionColumns } from "../_columns";
import SubscriptionActions from "./subscription-actions";
import SubscriptionStatus from "./subscription-status";

interface SubscriptionsTableProps {
  subscriptions: Subscription[];
  creditCards: CreditCard[];
}

const SubscriptionsTable = ({
  subscriptions,
  creditCards,
}: SubscriptionsTableProps) => {
  const columns = useMemo(
    () => getSubscriptionColumns(creditCards),
    [creditCards],
  );
  return (
    <DataTable
      columns={columns}
      data={subscriptions}
      renderCard={(subscription) => {
        const lastChargeDate = getLastChargeDate(subscription);
        return (
          <DataCard
            title={subscription.name}
            value={formatCurrency(subscription.amount)}
            details={[
              `Todo dia ${subscription.day}`,
              lastChargeDate && `Até ${formatDate(lastChargeDate)}`,
              TRANSACTION_CATEGORY_LABELS[subscription.category],
              getChargeMethod(subscription, creditCards),
            ]}
            status={<SubscriptionStatus subscription={subscription} />}
            actions={
              <SubscriptionActions
                subscription={subscription}
                creditCards={creditCards}
              />
            }
          />
        );
      }}
      emptyMessage="Nenhuma assinatura cadastrada."
    />
  );
};

export default SubscriptionsTable;
