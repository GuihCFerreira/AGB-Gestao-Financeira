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
} from "@agb-finance/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { PencilIcon, PiggyBankIcon } from "lucide-react";
import { useRouter } from "next/navigation";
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

  const { push } = useRouter();
  const targetAmount = form.watch("targetAmount");
  const { isSubmitting } = form.formState;

  const save = async (data: PiggyBankFormValues) => {
    let id: string | undefined;
    const isSaved = await runAction(
      async () => {
        const result = await upsertPiggyBank(data, piggyBank?.id);
        id = result.data;
        return result;
      },
      {
        success: `Cofrinho ${piggyBank ? "atualizado" : "criado"} com sucesso!`,
        error: "Erro ao salvar cofrinho.",
      },
    );
    if (isSaved) onSaved();
    return isSaved ? id : undefined;
  };

  const createAndPlan = async (data: PiggyBankFormValues) => {
    const id = await save(data);
    if (id) push(`/piggy-banks/${id}?plan=new`);
  };

  const canPlan = !piggyBank && Boolean(targetAmount);

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(save)} className="space-y-6">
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
                    disabled={piggyBank?.hasActivePlan}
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
                    disabled={piggyBank?.hasActivePlan}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        {piggyBank?.hasActivePlan && (
          <p className="text-muted-foreground text-sm">
            Exclua o plano mensal para poder mudar a meta ou a data final.
          </p>
        )}
        <DialogFooter className="flex-row flex-wrap justify-end gap-2 sm:space-x-0 max-sm:[&>button]:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button
            variant={canPlan ? "outline" : "default"}
            disabled={isSubmitting}
          >
            {piggyBank ? "Atualizar" : "Criar"}
          </Button>
          {canPlan && (
            <Button
              type="button"
              className="max-sm:order-first max-sm:!basis-full"
              disabled={isSubmitting}
              onClick={form.handleSubmit(createAndPlan)}
            >
              Criar e gerar plano
            </Button>
          )}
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
