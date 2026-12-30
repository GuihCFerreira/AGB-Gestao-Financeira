"use client";

import { payInvoice } from "@/app/_actions/credit-cards";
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import { formatCurrency } from "@/app/_utils/currency";
import {
  formatReferenceMonth,
  getToday,
  type Invoice,
  type InvoicePaymentForm,
  invoicePaymentFormSchema,
} from "@finance-ai/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleDollarSignIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

interface PayInvoiceButtonProps {
  creditCardId: string;
  invoice: Pick<Invoice, "month" | "openTotal">;
}

interface PaymentFormProps extends PayInvoiceButtonProps {
  onPaid: () => void;
}

const PaymentForm = ({
  creditCardId,
  invoice: { month, openTotal },
  onPaid,
}: PaymentFormProps) => {
  const form = useForm<InvoicePaymentForm>({
    resolver: zodResolver(
      invoicePaymentFormSchema.refine(({ amount }) => amount <= openTotal, {
        path: ["amount"],
        error: `O valor não pode passar de ${formatCurrency(openTotal)}.`,
      }),
    ),
    defaultValues: { amount: openTotal, date: getToday() },
  });

  const onSubmit = async (data: InvoicePaymentForm) => {
    try {
      const { error } = await payInvoice(creditCardId, month, data);
      if (error) {
        toast.error(error);
        return;
      }
      onPaid();
      toast.success("Pagamento registrado com sucesso!");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao registrar o pagamento.");
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="amount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Valor pago</FormLabel>
              <FormControl>
                <MoneyInput
                  placeholder="Digite o valor..."
                  value={field.value}
                  onValueChange={({ floatValue }) => field.onChange(floatValue)}
                  onBlur={field.onBlur}
                  disabled={field.disabled}
                />
              </FormControl>
              <FormDescription>
                Se pagar só uma parte, o restante continua em aberto.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Data do pagamento</FormLabel>
              <FormControl>
                <Input
                  type="date"
                  className="[color-scheme:dark]"
                  max={getToday()}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <p className="text-muted-foreground text-sm">
          Confira antes de confirmar: um pagamento não pode ser desfeito.
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            Confirmar pagamento
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

const PayInvoiceButton = (props: PayInvoiceButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const { month, openTotal } = props.invoice;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="w-full rounded-full font-bold sm:w-auto">
          Pagar fatura
          <CircleDollarSignIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Pagar fatura de {formatReferenceMonth(month)}
          </DialogTitle>
          <DialogDescription>
            Em aberto: {formatCurrency(openTotal)}
          </DialogDescription>
        </DialogHeader>
        <PaymentForm {...props} onPaid={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
};

export default PayInvoiceButton;
