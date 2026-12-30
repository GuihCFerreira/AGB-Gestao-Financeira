import { Button } from "@/app/_components/ui/button";
import { type Transaction, TransactionType } from "@finance-ai/shared";
import { CreditCardIcon, HandCoinsIcon } from "lucide-react";
import Link from "next/link";
import DeleteTransactionButton from "./delete-transaction-button";
import EditTransactionButton from "./edit-transaction-button";
import SettleTransactionButton from "./settle-transaction-button";

interface TransactionActionsProps {
  transaction: Transaction;
}

/** Tela em que a transação é alterada, quando não é a de Transações. */
const getOrigin = ({
  creditCardId,
  invoiceMonth,
  receivableId,
}: Transaction) => {
  if (creditCardId) {
    return {
      href: `/credit-cards?card=${creditCardId}&month=${invoiceMonth}`,
      label: "na fatura",
      icon: <CreditCardIcon />,
    };
  }
  if (receivableId) {
    return {
      href: `/receivables/${receivableId}`,
      label: "na conta a receber",
      icon: <HandCoinsIcon />,
    };
  }
  return null;
};

const TransactionActions = ({ transaction }: TransactionActionsProps) => {
  const origin = getOrigin(transaction);
  return (
    <div className="flex justify-end gap-1">
      {origin ? (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          asChild
        >
          <Link
            href={origin.href}
            aria-label={`Ver ${transaction.name} ${origin.label}`}
            title={`Ver ${origin.label}`}
          >
            {origin.icon}
          </Link>
        </Button>
      ) : (
        <>
          {transaction.type !== TransactionType.DEPOSIT &&
            !transaction.isSettled && (
              <SettleTransactionButton
                id={transaction.id}
                name={transaction.name}
                type={transaction.type}
              />
            )}
          <EditTransactionButton transaction={transaction} />
          <DeleteTransactionButton transactionId={transaction.id} />
        </>
      )}
    </div>
  );
};

export default TransactionActions;
