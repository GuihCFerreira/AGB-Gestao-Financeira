"use client";

import { upsertPiggyBank } from "@/app/_actions/piggy-banks";
import { MoneyInput } from "@/app/_components/money-input";
import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/_components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import { runAction } from "@/app/_utils/run-action";
import {
  type PiggyBank,
  type PiggyBankForm as PiggyBankFormValues,
  piggyBankFormSchema,
} from "@finance-ai/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { PencilIcon, PiggyBankIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

interface PiggyBankFormProps {
  piggyBank?: PiggyBank;
  onSaved: () => void;
}

const PiggyBankForm = ({ piggyBank, onSaved }: PiggyBankFormProps) => {
  const form = useForm<PiggyBankFormValues>({
    resolver: zodResolver(piggyBankFormSchema),
    defaultValues: {
      name: piggyBank?.name ?? "",
      targetAmount: piggyBank?.targetAmount ?? null,
      endDate: piggyBank?.endDate ?? null,
    },
  });

  const onSubmit = async (data: PiggyBankFormValues) => {
    const isSaved = await runAction(
      () => upsertPiggyBank(data, piggyBank?.id),
      {
        success: `Cofrinho ${piggyBank ? "atualizado" : "criado"} com sucesso!`,
        error: "Erro ao salvar cofrinho.",
      },
    );
    if (isSaved) onSaved();
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nome</FormLabel>
              <FormControl>
                <Input placeholder="Ex.: Monitor novo" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid items-start gap-6 sm:grid-cols-2 sm:gap-4">
          <FormField
            control={form.control}
            name="targetAmount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Valor da meta (opcional)</FormLabel>
                <FormControl>
                  <MoneyInput
                    placeholder="Digite o valor..."
                    value={field.value ?? ""}
                    onValueChange={({ floatValue }) =>
                      field.onChange(floatValue ?? null)
                    }
                    onBlur={field.onBlur}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="endDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Data final (opcional)</FormLabel>
                <FormControl>
                  <Input
                    type="date"
                    className="[color-scheme:dark]"
                    {...field}
                    value={field.value ?? ""}
                    onChange={({ target }) =>
                      field.onChange(target.value || null)
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <DialogFooter className="flex-row justify-end max-sm:[&>button]:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            {piggyBank ? "Atualizar" : "Criar"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

interface UpsertPiggyBankButtonProps {
  /** Sem ele, o diálogo cria um novo cofrinho. */
  piggyBank?: PiggyBank;
}

const UpsertPiggyBankButton = ({ piggyBank }: UpsertPiggyBankButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {piggyBank ? (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label={`Editar ${piggyBank.name}`}
            title={`Editar ${piggyBank.name}`}
          >
            <PencilIcon />
          </Button>
        ) : (
          <Button className="rounded-full font-bold">
            Novo cofrinho
            <PiggyBankIcon />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {piggyBank ? "Atualizar" : "Criar"} cofrinho
          </DialogTitle>
          <DialogDescription>
            A meta e a data final podem ficar em branco
          </DialogDescription>
        </DialogHeader>
        <PiggyBankForm piggyBank={piggyBank} onSaved={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
};

export default UpsertPiggyBankButton;
