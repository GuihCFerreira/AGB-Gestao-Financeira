import PageShell from "@/app/_components/page-shell";
import { Button } from "@/app/_components/ui/button";
import { Card } from "@/app/_components/ui/card";
import { ScrollArea } from "@/app/_components/ui/scroll-area";
import { api, ApiError } from "@/app/_lib/api";
import { formatCurrency } from "@/app/_utils/currency";
import { auth } from "@clerk/nextjs/server";
import {
  formatDate,
  type Receivable,
  receivableIdSchema,
} from "@agb-finance/shared";
import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import DepositButton from "../_components/deposit-button";
import PersonRow from "../_components/person-row";
import ReceivableActions from "../_components/receivable-actions";
import ReceivableStatusBadge from "../_components/receivable-status-badge";

const TOTALS = [
  { key: "total", label: "Total" },
  { key: "myShare", label: "Minha parte" },
  { key: "othersTotal", label: "A receber dos outros" },
  { key: "receivedTotal", label: "Recebido" },
  { key: "pendingTotal", label: "Pendente" },
  { key: "toDepositTotal", label: "A lançar" },
] as const;

const getReceivable = async (id: string): Promise<Receivable> => {
  if (!receivableIdSchema.safeParse(id).success) notFound();
  try {
    return await api.getReceivable(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
};

interface ReceivablePageProps {
  params: Promise<{ id: string }>;
}

const ReceivablePage = async ({ params }: ReceivablePageProps) => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const { id } = await params;
  const [receivable, expenses] = await Promise.all([
    getReceivable(id),
    api.getLinkableExpenses(),
  ]);
  const { name, status, expense, people, toDepositTotal } = receivable;

  return (
    <PageShell>
      <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Button
            variant="link"
            className="text-muted-foreground h-auto p-0"
            asChild
          >
            <Link href="/receivables">
              <ChevronLeftIcon />
              Contas a receber
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="min-w-0 break-words text-2xl font-bold">{name}</h1>
            <ReceivableStatusBadge status={status} />
            <ReceivableActions receivable={receivable} expenses={expenses} />
          </div>
          <p className="text-muted-foreground text-sm">
            {expense
              ? `Despesa vinculada: ${expense.name}, ${formatDate(expense.date)}${expense.installments > 1 ? ` (${expense.installments} parcelas)` : ""}`
              : "Sem despesa vinculada"}
          </p>
        </div>
        {toDepositTotal > 0 && <DepositButton receivable={receivable} />}
      </div>
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 sm:p-6 xl:grid-cols-6">
        {TOTALS.map(({ key, label }) => (
          <div key={key} className="space-y-1">
            <p className="text-muted-foreground text-sm">{label}</p>
            <p className="text-lg font-bold sm:text-xl">
              {formatCurrency(receivable[key])}
            </p>
          </div>
        ))}
      </Card>
      <ScrollArea className="h-full">
        <ul className="divide-y rounded-md border">
          {people.map((person) => (
            <PersonRow
              key={person.id}
              receivable={receivable}
              person={person}
            />
          ))}
        </ul>
      </ScrollArea>
    </PageShell>
  );
};

export default ReceivablePage;
