"use client";

import { usePiggyBanks } from "@/app/_components/piggy-banks-provider";
import { Card } from "@/app/_components/ui/card";
import { SortControl } from "@/app/_components/ui/sort-control";
import { formatCurrency } from "@/app/_utils/currency";
import {
  type PiggyBank,
  type PiggyBankSort,
  sortPiggyBanks,
} from "@agb-finance/shared";
import { PiggyBankIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import PiggyBankBadge from "./piggy-bank-badge";
import PiggyBankGoal from "./piggy-bank-goal";

const SORT_OPTIONS: { id: PiggyBankSort["id"]; label: string }[] = [
  { id: "createdAt", label: "Data de criação" },
  { id: "name", label: "Nome" },
  { id: "available", label: "Valor guardado" },
  { id: "progress", label: "Progresso da meta" },
  { id: "endDate", label: "Data final" },
];

const PiggyBankCards = ({ piggyBanks }: { piggyBanks: PiggyBank[] }) => (
  <ul className="grid gap-3 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
    {piggyBanks.map((piggyBank) => (
      <li key={piggyBank.id}>
        <Link href={`/piggy-banks/${piggyBank.id}`} className="block h-full">
          <Card className="hover:bg-muted/50 flex h-full flex-col gap-4 p-4 sm:p-6">
            {/* Ocupa a sobra de altura, com o valor no meio dela. */}
            <div className="flex grow items-center gap-4">
              <div className="bg-primary/10 text-primary shrink-0 rounded-lg p-3">
                <PiggyBankIcon size={20} />
              </div>
              <div className="min-w-0 grow space-y-1">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 break-words font-bold">
                    {piggyBank.name}
                  </h3>
                  <PiggyBankBadge piggyBank={piggyBank} />
                </div>
                <p className="text-2xl font-bold">
                  {formatCurrency(piggyBank.available)}
                </p>
              </div>
            </div>
            <PiggyBankGoal piggyBank={piggyBank} />
          </Card>
        </Link>
      </li>
    ))}
  </ul>
);

const PiggyBankList = () => {
  const [sort, setSort] = useState<PiggyBankSort>({
    id: "createdAt",
    desc: true,
  });
  const piggyBanks = sortPiggyBanks(usePiggyBanks(), sort);
  const active = piggyBanks.filter(({ isArchived }) => !isArchived);
  const archived = piggyBanks.filter(({ isArchived }) => isArchived);

  return (
    <>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Meus cofrinhos</h2>
          {(active.length > 1 || archived.length > 1) && (
            <SortControl
              className="w-full sm:w-80"
              options={SORT_OPTIONS}
              value={sort}
              onChange={setSort}
            />
          )}
        </div>
        {active.length > 0 ? (
          <PiggyBankCards piggyBanks={active} />
        ) : (
          <p className="text-muted-foreground rounded-md border p-8 text-center text-sm">
            Nenhum cofrinho por aqui. Crie um para juntar dinheiro para algo,
            com ou sem meta.
          </p>
        )}
      </section>
      {archived.length > 0 && (
        <details className="group space-y-4">
          <summary className="text-muted-foreground cursor-pointer text-sm font-bold">
            Arquivados ({archived.length})
          </summary>
          <PiggyBankCards piggyBanks={archived} />
        </details>
      )}
    </>
  );
};

export default PiggyBankList;
