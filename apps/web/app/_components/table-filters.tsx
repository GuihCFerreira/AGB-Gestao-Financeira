"use client";

import type { TransactionType } from "@agb-finance/shared";
import { ChevronDownIcon, ListFilterIcon, XIcon } from "lucide-react";
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useId,
  useState,
} from "react";
import { useCategoryOptions } from "./categories-provider";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

/** Valor dos filtros de seleção que não restringem. */
export const ALL = "ALL";
const NO_FILTERS = { from: "", to: "", type: ALL, category: ALL, status: ALL };

type Filters = typeof NO_FILTERS;

const TableFiltersContext = createContext<{
  filters: Filters;
  setFilters: Dispatch<SetStateAction<Filters>>;
} | null>(null);

export const useTableFilters = () => {
  const context = useContext(TableFiltersContext);
  if (!context) throw new Error("Falta o TableFiltersProvider na página.");
  return context;
};

/** Liga o botão de filtros, no topo da página, à `FilterableTable`. */
export const TableFiltersProvider = ({ children }: { children: ReactNode }) => {
  const [filters, setFilters] = useState(NO_FILTERS);
  return (
    <TableFiltersContext.Provider value={{ filters, setFilters }}>
      {children}
    </TableFiltersContext.Provider>
  );
};

interface Option {
  value: string;
  label: string;
}

interface FilterSelectProps {
  label: string;
  allLabel: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
}

const FilterSelect = ({
  label,
  allLabel,
  options,
  value,
  onChange,
}: FilterSelectProps) => {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[{ value: ALL, label: allLabel }, ...options].map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

interface FilterDateProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

const FilterDate = ({ label, value, onChange }: FilterDateProps) => {
  const id = useId();
  return (
    // Em meia largura, o ícone do calendário não cabe no celular.
    <div className="min-w-0 space-y-2 max-sm:col-span-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        value={value}
        onChange={({ target }) => onChange(target.value)}
      />
    </div>
  );
};

interface TableFiltersProps {
  typeOptions: Option[];
  /** Tipo dos itens da tabela, se for um só, para limitar as categorias. */
  itemType?: TransactionType;
  /** Sem as opções, o filtro por situação não aparece. */
  statusOptions?: Option[];
}

const TableFilters = ({
  typeOptions,
  itemType,
  statusOptions,
}: TableFiltersProps) => {
  const { filters, setFilters } = useTableFilters();
  const categoryOptions = useCategoryOptions(itemType);
  const activeCount = Object.keys(NO_FILTERS).filter(
    (key) => filters[key as keyof Filters] !== NO_FILTERS[key as keyof Filters],
  ).length;
  const getFieldProps = (key: keyof Filters) => ({
    value: filters[key],
    onChange: (value: string) =>
      setFilters((current) => ({ ...current, [key]: value })),
  });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="shrink-0 rounded-full">
          <ListFilterIcon />
          Filtros{activeCount > 0 && ` (${activeCount})`}
          <ChevronDownIcon className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label="Filtros"
        className="grid max-h-[var(--radix-popover-content-available-height)] w-[calc(100vw-2rem)] grid-cols-2 gap-4 overflow-y-auto sm:w-96"
        // Sem isso, o foco iria para a data, que no celular abre o calendário.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <FilterDate label="De" {...getFieldProps("from")} />
        <FilterDate label="Até" {...getFieldProps("to")} />
        <FilterSelect
          label="Tipo"
          allLabel="Todos"
          options={typeOptions}
          {...getFieldProps("type")}
        />
        <FilterSelect
          label="Categoria"
          allLabel="Todas"
          options={categoryOptions}
          {...getFieldProps("category")}
        />
        {statusOptions && (
          <FilterSelect
            label="Situação"
            allLabel="Todas"
            options={statusOptions}
            {...getFieldProps("status")}
          />
        )}
        <Button
          variant="ghost"
          className="text-muted-foreground col-span-2"
          disabled={activeCount === 0}
          onClick={() => setFilters(NO_FILTERS)}
        >
          <XIcon />
          Limpar filtros
        </Button>
      </PopoverContent>
    </Popover>
  );
};

export default TableFilters;
