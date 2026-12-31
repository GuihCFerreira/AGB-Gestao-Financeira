"use client";

import * as React from "react";
import { ptBR } from "date-fns/locale";
import { Calendar as CalendarIcon } from "lucide-react";

import { cn } from "@/app/_lib/utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { SelectSingleEventHandler } from "react-day-picker";

interface DatePickerProps {
  value?: Date;
  onChange?: SelectSingleEventHandler;
  /** Último dia que pode ser escolhido. */
  max?: Date;
}

export const DatePicker = ({ value, onChange, max }: DatePickerProps) => {
  const [isOpen, setIsOpen] = React.useState(false);

  const handleSelect: SelectSingleEventHandler = (...args) => {
    onChange?.(...args);
    setIsOpen(false);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={"outline"}
          className={cn(
            "w-full justify-start text-left text-base font-normal md:text-sm",
            !value && "text-muted-foreground",
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {value ? (
            new Date(value).toLocaleDateString("pt-BR", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })
          ) : (
            <span>Selecione uma data...</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar
          mode="single"
          selected={value}
          onSelect={handleSelect}
          // Sem isso, clicar no dia já escolhido apagaria a data.
          required
          disabled={max && { after: max }}
          toMonth={max}
          initialFocus
          locale={ptBR}
        />
      </PopoverContent>
    </Popover>
  );
};
