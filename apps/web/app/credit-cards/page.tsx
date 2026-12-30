import { auth } from "@clerk/nextjs/server";
import { getOpenInvoiceMonth, referenceMonthSchema } from "@finance-ai/shared";
import { redirect } from "next/navigation";
import Navbar from "../_components/navbar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../_components/ui/card";
import { ScrollArea } from "../_components/ui/scroll-area";
import { api } from "../_lib/api";
import AddPurchaseButton from "./_components/add-purchase-button";
import CreditCardDialog from "./_components/credit-card-dialog";
import CreditCardForm from "./_components/credit-card-form";
import CreditCardSelect from "./_components/credit-card-select";
import InvoiceSummary from "./_components/invoice-summary";
import InvoiceTable from "./_components/invoice-table";

interface CreditCardsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const CreditCardsPage = async ({ searchParams }: CreditCardsPageProps) => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  const [params, creditCards] = await Promise.all([
    searchParams,
    api.getCreditCards(),
  ]);
  // Sem um cartão válido na URL, abre o último acessado, que vem primeiro.
  const creditCard =
    creditCards.find(({ id }) => id === params.card) ?? creditCards[0];

  if (!creditCard) {
    return (
      <>
        <Navbar />
        <div className="flex h-full items-center justify-center overflow-auto p-6">
          <Card className="w-full max-w-lg">
            <CardHeader>
              <CardTitle>Cadastre seu primeiro cartão</CardTitle>
              <CardDescription>
                Com ele, você acompanha as compras, as parcelas e as assinaturas
                de cada fatura.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CreditCardForm />
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  const month =
    referenceMonthSchema.safeParse(params.month).data ??
    getOpenInvoiceMonth(creditCard);
  const invoice = await api.getInvoice(creditCard.id, month);

  return (
    <>
      <Navbar />
      <div className="flex flex-col space-y-6 overflow-hidden p-6">
        <div className="flex w-full items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <h1 className="text-2xl font-bold">{creditCard.name}</h1>
              <CreditCardDialog key={creditCard.id} creditCard={creditCard} />
            </div>
            {creditCard.institution && (
              <p className="text-muted-foreground text-sm">
                {creditCard.institution}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {creditCards.length > 1 && (
              <CreditCardSelect
                creditCards={creditCards}
                selectedId={creditCard.id}
              />
            )}
            <CreditCardDialog />
            <AddPurchaseButton
              creditCards={creditCards}
              creditCardId={creditCard.id}
            />
          </div>
        </div>
        <InvoiceSummary creditCard={creditCard} invoice={invoice} />
        <ScrollArea className="h-full">
          <InvoiceTable items={invoice.items} creditCards={creditCards} />
        </ScrollArea>
      </div>
    </>
  );
};

export default CreditCardsPage;
