import { Button } from "@/app/_components/ui/button";
import type { CreditCard, InvoiceItem } from "@agb-finance/shared";
import Link from "next/link";
import PurchaseActions from "./purchase-actions";

interface InvoiceItemActionsProps {
  item: InvoiceItem;
  creditCards: CreditCard[];
}

const InvoiceItemActions = ({ item, creditCards }: InvoiceItemActionsProps) => {
  if (!item.purchase) {
    return (
      <Button variant="link" className="text-muted-foreground px-0" asChild>
        <Link href="/subscriptions">Ver assinaturas</Link>
      </Button>
    );
  }
  if (!item.purchase.hasEditable) {
    return (
      <span className="text-muted-foreground text-sm">
        Fatura fechada ou paga
      </span>
    );
  }
  return (
    <PurchaseActions
      item={{ ...item, purchase: item.purchase }}
      creditCards={creditCards}
    />
  );
};

export default InvoiceItemActions;
