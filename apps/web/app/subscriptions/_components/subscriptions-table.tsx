"use client";

import { DataTable } from "@/app/_components/ui/data-table";
import type { CreditCard, Subscription } from "@finance-ai/shared";
import { useMemo } from "react";
import { getSubscriptionColumns } from "../_columns";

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
      emptyMessage="Nenhuma assinatura cadastrada."
    />
  );
};

export default SubscriptionsTable;
