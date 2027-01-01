"use client";

import {
  createCreditCard,
  updateCreditCard,
} from "@/app/_actions/credit-cards";
import { Button } from "@/app/_components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/_components/ui/select";
import {
  type CreditCard,
  type CreditCardForm as CreditCardFormValues,
  creditCardFormSchema,
} from "@agb-finance/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

const DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => String(index + 1));

const DAY_FIELDS = [
  { name: "closingDay", label: "Dia do fechamento" },
  { name: "dueDay", label: "Dia do vencimento" },
] as const;

interface CreditCardFormProps {
  creditCard?: CreditCard;
  onSaved?: () => void;
}

const CreditCardForm = ({ creditCard, onSaved }: CreditCardFormProps) => {
  const { push } = useRouter();
  const form = useForm<CreditCardFormValues>({
    resolver: zodResolver(creditCardFormSchema),
    defaultValues: creditCard ?? { name: "", institution: null },
  });

  const onSubmit = async (data: CreditCardFormValues) => {
    try {
      if (creditCard) {
        const { error } = await updateCreditCard(creditCard.id, data);
        if (error) {
          toast.error(error);
          return;
        }
      } else {
        const { data: created, error } = await createCreditCard(data);
        if (!created) {
          toast.error(error);
          return;
        }
        push(`/credit-cards?card=${created.id}`);
      }
      onSaved?.();
      toast.success(
        `Cartão ${creditCard ? "atualizado" : "adicionado"} com sucesso!`,
      );
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar cartão.");
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nome do cartão</FormLabel>
              <FormControl>
                <Input placeholder="Ex.: Cartão do dia a dia" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="institution"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Instituição (opcional)</FormLabel>
              <FormControl>
                <Input
                  placeholder="Ex.: Nubank"
                  {...field}
                  value={field.value ?? ""}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="space-y-2">
          <div className="grid grid-cols-2 items-start gap-4">
            {DAY_FIELDS.map(({ name, label }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{label}</FormLabel>
                    <Select
                      onValueChange={(day) => field.onChange(Number(day))}
                      defaultValue={field.value?.toString()}
                      disabled={creditCard?.hasTransactions}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DAY_OPTIONS.map((day) => (
                          <SelectItem key={day} value={day}>
                            {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
          <p className="text-muted-foreground text-sm">
            {creditCard?.hasTransactions
              ? "O cartão já tem lançamentos, então os dias não podem mudar e ele não pode ser excluído."
              : "Depois do primeiro lançamento, os dias não podem mais mudar."}
          </p>
        </div>
        <div className="flex justify-end">
          <Button disabled={form.formState.isSubmitting}>
            {creditCard ? "Atualizar" : "Adicionar cartão"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default CreditCardForm;
