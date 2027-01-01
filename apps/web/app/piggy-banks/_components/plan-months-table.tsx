"use client";

import { undoPlanMonth } from "@/app/_actions/piggy-banks";
import ConfirmButton from "@/app/_components/confirm-button";
import DataCard from "@/app/_components/data-card";
import { Badge } from "@/app/_components/ui/badge";
import { Button } from "@/app/_components/ui/button";
import { DataTable } from "@/app/_components/ui/data-table";
import { formatCurrency } from "@/app/_utils/currency";
import { runAction } from "@/app/_utils/run-action";
import {
  formatReferenceMonth,
  getPlanStartMonths,
  type PiggyBankPlan,
  type PiggyBankPlanTracking,
  type PlanMonth,
  type PlanProgress,
} from "@agb-finance/shared";
import type { ColumnDef } from "@tanstack/react-table";
import { Undo2Icon } from "lucide-react";
import ConfirmMonthButton from "./confirm-month-button";

const capitalize = (text: string) => text[0]!.toUpperCase() + text.slice(1);

const getStatus = ({ month, status }: PlanMonth, isNext: boolean) => {
  if (status === "CONFIRMED") {
    return { label: "Confirmado", className: "text-primary" };
  }
  if (status === "DISMISSED") {
    return { label: "Dispensado", className: "text-muted-foreground" };
  }
  if (month < getPlanStartMonths()[0]) {
    return { label: "Atrasado", className: "text-amber-400" };
  }
  return isNext
    ? { label: "Próximo", className: "text-foreground" }
    : { label: "Pendente", className: "text-muted-foreground" };
};

interface PlanMonthsTableProps {
  piggyBankId: string;
  plan: PiggyBankPlan & { tracking: PiggyBankPlanTracking };
  progress: PlanProgress;
  isArchived: boolean;
}

const PlanMonthsTable = ({
  piggyBankId,
  plan,
  progress,
  isArchived,
}: PlanMonthsTableProps) => {
  const { months, nextMonth } = progress;

  const renderStatus = (month: PlanMonth) => {
    const { label, className } = getStatus(month, month === nextMonth);
    return (
      <Badge variant="outline" className={`pointer-events-none ${className}`}>
        {label}
      </Badge>
    );
  };

  const renderActions = (month: PlanMonth) => {
    if (isArchived) return null;
    if (month === nextMonth) {
      return (
        <ConfirmMonthButton
          piggyBankId={piggyBankId}
          plan={plan}
          progress={progress}
          nextMonth={month}
        >
          <Button size="sm" variant="outline">
            Confirmar
          </Button>
        </ConfirmMonthButton>
      );
    }
    if (month.deposited !== 0 || month.entryId === null) return null;
    const { entryId } = month;
    const name = formatReferenceMonth(month.month);
    return (
      <ConfirmButton
        icon={Undo2Icon}
        label={`Desfazer ${name}`}
        title={`Desfazer a confirmação de ${name}?`}
        description="O mês foi confirmado sem nenhum valor e volta a ficar pendente. O plano é recalculado."
        confirmLabel="Desfazer"
        onConfirm={() =>
          runAction(() => undoPlanMonth(piggyBankId, entryId), {
            success: "Confirmação desfeita com sucesso!",
            error: "Erro ao desfazer a confirmação.",
          })
        }
      />
    );
  };

  /** Valor de antes, se uma falta foi distribuída para o mês. */
  const getOriginal = (month: PlanMonth) => {
    const original = plan.amounts[months.indexOf(month)]!;
    return original === month.planned
      ? null
      : `era ${formatCurrency(original)}`;
  };

  const columns: ColumnDef<PlanMonth>[] = [
    {
      accessorKey: "month",
      header: "Mês",
      cell: ({ row: { original: month } }) =>
        capitalize(formatReferenceMonth(month.month)),
    },
    {
      accessorKey: "planned",
      header: "Previsto",
      cell: ({ row: { original: month } }) => (
        <>
          {formatCurrency(month.planned)}{" "}
          <span className="text-muted-foreground text-xs">
            {getOriginal(month)}
          </span>
        </>
      ),
    },
    {
      accessorKey: "deposited",
      header: "Depositado",
      cell: ({ row: { original: month } }) => (
        <span className="font-bold">
          {month.deposited === null ? "—" : formatCurrency(month.deposited)}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Situação",
      cell: ({ row: { original: month } }) => renderStatus(month),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row: { original: month } }) => (
        // A mesma altura em todas as linhas, com ou sem botão.
        <div className="flex h-10 items-center justify-end">
          {renderActions(month)}
        </div>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={months}
      renderCard={(month) => (
        <DataCard
          title={capitalize(formatReferenceMonth(month.month))}
          value={formatCurrency(month.deposited ?? month.planned)}
          details={[
            month.deposited !== null &&
              `Previsto: ${formatCurrency(month.planned)}`,
            getOriginal(month),
          ]}
          status={renderStatus(month)}
          actions={renderActions(month)}
        />
      )}
    />
  );
};

export default PlanMonthsTable;
