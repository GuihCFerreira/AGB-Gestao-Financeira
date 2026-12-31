"use client";

import type { SortDirection } from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";

import { cn } from "@/app/_lib/utils";

import { Button } from "./button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

export const SortIcon = ({
  direction,
}: {
  direction: SortDirection | false;
}) => {
  if (!direction) return <ArrowUpDownIcon className="opacity-50" />;
  return direction === "asc" ? <ArrowUpIcon /> : <ArrowDownIcon />;
};

interface Sort<TId extends string> {
  id: TId;
  desc: boolean;
}

interface SortControlProps<TId extends string> {
  options: { id: TId; label: string }[];
  value: Sort<TId>;
  onChange: (value: Sort<TId>) => void;
  className?: string;
}

/** Escolha do campo e da direção, para listas sem cabeçalho de colunas. */
export const SortControl = <TId extends string>({
  options,
  value,
  onChange,
  className,
}: SortControlProps<TId>) => (
  <div className={cn("flex gap-2", className)}>
    <Select
      value={value.id}
      onValueChange={(id) => onChange({ ...value, id: id as TId })}
    >
      <SelectTrigger aria-label="Ordenar por">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(({ id, label }) => (
          <SelectItem key={id} value={id}>
            Ordenar por {label.toLowerCase()}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
    <Button
      variant="outline"
      size="icon"
      className="shrink-0"
      aria-label={
        value.desc
          ? "Ordem decrescente. Mudar para crescente"
          : "Ordem crescente. Mudar para decrescente"
      }
      onClick={() => onChange({ ...value, desc: !value.desc })}
    >
      <SortIcon direction={value.desc ? "desc" : "asc"} />
    </Button>
  </div>
);
