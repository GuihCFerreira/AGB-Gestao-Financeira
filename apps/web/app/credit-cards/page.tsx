import { auth } from "@clerk/nextjs/server";
import { getOpenInvoiceMonth, referenceMonthSchema } from "@finance-ai/shared";
import { redirect } from "next/navigation";
import PageShell from "../_components/page-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../_components/ui/card";
import TableFilters, {
  TableFiltersProvider,
} from "../_components/table-filters";
import { EXPENSE_CATEGORY_OPTIONS } from "../_constants/transactions";
import { api } from "../_lib/api";
import AddPurchaseButton from "./_components/add-purchase-button";
import CreditCardDialog from "./_components/credit-card-dialog";
import CreditCardForm from "./_components/credit-card-form";
import CreditCardSelect from "./_components/credit-card-select";
import DeleteCreditCardButton from "./_components/delete-credit-card-button";
import { INVOICE_ITEM_KIND_OPTIONS } from "./_components/invoice-item-type";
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
      <PageShell className="items-center lg:overflow-y-auto">
        <Card className="my-auto w-full max-w-lg">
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
      </PageShell>
    );
  }

  const month =
    referenceMonthSchema.safeParse(params.month).data ??
    getOpenInvoiceMonth(creditCard);
  const invoice = await api.getInvoice(creditCard.id, month);

  return (
    <PageShell>
      <TableFiltersProvider>
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1">
              <h1 className="text-2xl font-bold">{creditCard.name}</h1>
              <CreditCardDialog key={creditCard.id} creditCard={creditCard} />
              {!creditCard.hasTransactions && (
                <DeleteCreditCardButton creditCard={creditCard} />
              )}
            </div>
            {creditCard.institution && (
              <p className="text-muted-foreground text-sm">
                {creditCard.institution}
              </p>
            )}
          </div>
          <TableFilters
            typeOptions={INVOICE_ITEM_KIND_OPTIONS}
            categoryOptions={EXPENSE_CATEGORY_OPTIONS}
          />
          <div className="flex flex-wrap items-center gap-3 max-lg:w-full max-sm:[&>button]:flex-1">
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
        <InvoiceTable items={invoice.items} creditCards={creditCards} />
      </TableFiltersProvider>
    </PageShell>
  );
};

export default CreditCardsPage;
