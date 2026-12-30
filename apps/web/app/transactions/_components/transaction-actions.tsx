import { Button } from "@/app/_components/ui/button";
import { type Transaction, TransactionType } from "@finance-ai/shared";
import { CreditCardIcon } from "lucide-react";
import Link from "next/link";
import DeleteTransactionButton from "./delete-transaction-button";
import EditTransactionButton from "./edit-transaction-button";
import SettleTransactionButton from "./settle-transaction-button";

interface TransactionActionsProps {
  transaction: Transaction;
}

const TransactionActions = ({ transaction }: TransactionActionsProps) => (
  <div className="flex justify-end gap-1">
    {transaction.creditCardId ? (
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        asChild
      >
        <Link
          href={`/credit-cards?card=${transaction.creditCardId}&month=${transaction.invoiceMonth}`}
          aria-label={`Ver ${transaction.name} na fatura`}
          title="Ver na fatura"
        >
          <CreditCardIcon />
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

export default TransactionActions;
