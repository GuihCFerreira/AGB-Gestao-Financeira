import { deletePurchase } from "@/app/_actions/credit-cards";
import ScopeDialog from "@/app/_components/scope-dialog";
import { Button } from "@/app/_components/ui/button";
import { useReceivableChoice } from "@/app/_components/use-receivable-choice";
import {
  type CreditCard,
  type InvoiceItem,
  type InvoicePurchase,
  PurchaseScope,
} from "@agb-finance/shared";
import { PencilIcon, TrashIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { getPurchaseScopeOptions } from "./purchase-scope";
import UpsertPurchaseDialog from "./upsert-purchase-dialog";

interface PurchaseActionsProps {
  item: InvoiceItem & { purchase: InvoicePurchase };
  creditCards: CreditCard[];
}

const PurchaseActions = ({ item, creditCards }: PurchaseActionsProps) => {
  const { purchase } = item;
  const [editIsOpen, setEditIsOpen] = useState(false);
  const [deleteIsOpen, setDeleteIsOpen] = useState(false);
  const { saveExpense, receivableDialog } = useReceivableChoice();
  const isInstallmentPurchase = purchase.installments > 1;

  const handleDelete = async (scope: PurchaseScope) => {
    try {
      const { error, isCanceled } = await saveExpense((receivableUpdate) =>
        deletePurchase(purchase.id, scope, receivableUpdate),
      );
      if (isCanceled) return;
      if (error) {
        toast.error(error);
        return;
      }
      setDeleteIsOpen(false);
      toast.success("Compra excluída com sucesso.");
    } catch (error) {
      console.error(error);
      toast.error("Ocorreu um erro ao excluir a compra.");
    }
  };

  return (
    <div className="flex gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        aria-label={`Editar ${item.name}`}
        onClick={() => setEditIsOpen(true)}
      >
        <PencilIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        aria-label={`Excluir ${item.name}`}
        onClick={() => setDeleteIsOpen(true)}
      >
        <TrashIcon />
      </Button>
      <UpsertPurchaseDialog
        isOpen={editIsOpen}
        setIsOpen={setEditIsOpen}
        creditCards={creditCards}
        creditCardId={purchase.creditCardId}
        item={item}
      />
      <ScopeDialog
        isOpen={deleteIsOpen}
        setIsOpen={setDeleteIsOpen}
        title={
          isInstallmentPurchase
            ? `Excluir quais parcelas de ${item.name}?`
            : `Excluir ${item.name}?`
        }
        description={`Essa ação não pode ser desfeita.${isInstallmentPurchase ? " Parcelas de faturas fechadas ou pagas são mantidas." : ""}`}
        options={
          isInstallmentPurchase
            ? getPurchaseScopeOptions(purchase)
            : [{ scope: PurchaseScope.ALL, label: "Excluir compra" }]
        }
        onSelect={handleDelete}
      />
      {receivableDialog}
    </div>
  );
};

export default PurchaseActions;
