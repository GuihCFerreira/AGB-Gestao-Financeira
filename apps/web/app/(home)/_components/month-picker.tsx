"use client";

import { Button } from "@/app/_components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/app/_components/ui/popover";
import {
  getCurrentPeriod,
  type Period,
  toReferenceMonth,
} from "@agb-finance/shared";
import { ChevronLeftIcon, ChevronRightIcon, EllipsisIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { getMonthHref } from "../_utils/month-href";

const MONTHS = [
  { value: "01", label: "Jan" },
  { value: "02", label: "Fev" },
  { value: "03", label: "Mar" },
  { value: "04", label: "Abr" },
  { value: "05", label: "Mai" },
  { value: "06", label: "Jun" },
  { value: "07", label: "Jul" },
  { value: "08", label: "Ago" },
  { value: "09", label: "Set" },
  { value: "10", label: "Out" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dez" },
];

interface MonthPickerProps {
  period: Period;
}

/** Vai direto para qualquer mês, sem passar por um de cada vez. */
const MonthPicker = ({ period }: MonthPickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [year, setYear] = useState(Number(period.year));

  const handleOpenChange = (open: boolean) => {
    setYear(Number(period.year));
    setIsOpen(open);
  };
  const close = () => setIsOpen(false);

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Escolher mês e ano">
          <EllipsisIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="space-y-3">
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Ano anterior"
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <p className="font-bold" aria-live="polite">
            {year}
          </p>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Próximo ano"
            onClick={() => setYear(year + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {MONTHS.map(({ value, label }) => {
            const isSelected =
              value === period.month && String(year) === period.year;
            return (
              <Button
                key={value}
                variant={isSelected ? "default" : "ghost"}
                asChild
              >
                <Link
                  href={getMonthHref(`${year}-${value}`)}
                  aria-current={isSelected ? "date" : undefined}
                  onClick={close}
                >
                  {label}
                </Link>
              </Button>
            );
          })}
        </div>
        <Button variant="outline" className="w-full" asChild>
          <Link
            href={getMonthHref(toReferenceMonth(getCurrentPeriod()))}
            onClick={close}
          >
            Ir para o mês atual
          </Link>
        </Button>
      </PopoverContent>
    </Popover>
  );
};

export default MonthPicker;
