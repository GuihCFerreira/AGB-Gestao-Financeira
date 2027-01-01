import type { Subscription } from "@agb-finance/shared";

/** Por que o lançamento atual não pode ser alterado, se for o caso. */
export const getCurrentBlockedReason = ({
  currentTransaction,
}: Subscription) => {
  if (!currentTransaction) {
    return "Não há lançamento neste mês, então só os próximos podem mudar.";
  }
  if (currentTransaction.isLocked) {
    return "O lançamento deste mês já foi pago ou está em uma fatura fechada ou paga, então só os próximos podem mudar.";
  }
};

/** No cartão, "este mês" é a fatura aberta. */
export const getCurrentMonthHint = ({ creditCardId }: Subscription) =>
  creditCardId ? " No cartão, o mês atual é o da fatura aberta." : "";
