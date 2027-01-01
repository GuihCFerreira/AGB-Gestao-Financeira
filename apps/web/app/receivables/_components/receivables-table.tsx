"use client";

import DataCard from "@/app/_components/data-card";
import { DataTable } from "@/app/_components/ui/data-table";
import { formatCurrency } from "@/app/_utils/currency";
import type { Receivable } from "@agb-finance/shared";
import { receivableColumns } from "../_columns";
import ReceivableLink from "./receivable-link";
import ReceivableStatusBadge from "./receivable-status-badge";

interface ReceivablesTableProps {
  receivables: Receivable[];
}

const ReceivablesTable = ({ receivables }: ReceivablesTableProps) => (
  <DataTable
    columns={receivableColumns}
    data={receivables}
    renderCard={(receivable) => (
      <DataCard
        title={receivable.name}
        value={formatCurrency(receivable.total)}
        details={[
          `Pendente: ${formatCurrency(receivable.pendingTotal)}`,
          `Recebido: ${formatCurrency(receivable.receivedTotal)}`,
          receivable.toDepositTotal > 0 &&
            `A lançar: ${formatCurrency(receivable.toDepositTotal)}`,
        ]}
        status={<ReceivableStatusBadge status={receivable.status} />}
        actions={<ReceivableLink receivable={receivable} />}
      />
    )}
    emptyMessage="Nenhuma conta a receber cadastrada."
  />
);

export default ReceivablesTable;
