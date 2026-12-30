"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/_components/ui/select";
import { getCurrentPeriod, type Period } from "@finance-ai/shared";
import { useRouter } from "next/navigation";

const MONTH_OPTIONS = [
  { value: "01", label: "Janeiro" },
  { value: "02", label: "Fevereiro" },
  { value: "03", label: "Março" },
  { value: "04", label: "Abril" },
  { value: "05", label: "Maio" },
  { value: "06", label: "Junho" },
  { value: "07", label: "Julho" },
  { value: "08", label: "Agosto" },
  { value: "09", label: "Setembro" },
  { value: "10", label: "Outubro" },
  { value: "11", label: "Novembro" },
  { value: "12", label: "Dezembro" },
];

const YEARS_AROUND_CURRENT = 5;

/** Anos próximos do atual, mais o selecionado se ele vier de fora na URL. */
const getYearOptions = (selectedYear: string) => {
  const currentYear = Number(getCurrentPeriod().year);
  const years = Array.from(
    { length: YEARS_AROUND_CURRENT * 2 + 1 },
    (_, index) => String(currentYear - YEARS_AROUND_CURRENT + index),
  );
  return years.includes(selectedYear) ? years : [...years, selectedYear].sort();
};

interface TimeSelectProps {
  period: Period;
}

const TimeSelect = ({ period }: TimeSelectProps) => {
  const { push } = useRouter();

  const handlePeriodChange = (change: Partial<Period>) => {
    push(`/?${new URLSearchParams({ ...period, ...change })}`);
  };

  return (
    <>
      <Select
        onValueChange={(month) => handlePeriodChange({ month })}
        value={period.month}
      >
        <SelectTrigger aria-label="Mês" className="w-[150px] rounded-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MONTH_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        onValueChange={(year) => handlePeriodChange({ year })}
        value={period.year}
      >
        <SelectTrigger aria-label="Ano" className="w-[100px] rounded-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {getYearOptions(period.year).map((year) => (
            <SelectItem key={year} value={year}>
              {year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
};

export default TimeSelect;
