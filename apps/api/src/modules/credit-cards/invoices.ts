import {
  getInvoiceStatus,
  getOpenInvoiceMonth,
  type InvoicePaymentForm,
  InvoiceStatus,
  toCents,
} from "@agb-finance/shared";
import { type CreditCard, Prisma, type PrismaClient } from "@prisma/client";
import { ZERO } from "../../lib/amounts";
import { HttpError } from "../../lib/errors";

type Db = Prisma.TransactionClient;

export const getCreditCard = async (
  db: Db,
  userId: string,
  id: string,
): Promise<CreditCard> => {
  const card = await db.creditCard.findFirst({ where: { id, userId } });
  if (!card) throw new HttpError(404, "Cartão não encontrado");
  return card;
};

/**
 * Segura os cartões até o fim da transação, para um pagamento e uma mudança
 * simultâneos não deixarem a fatura com mais pagamentos do que despesas.
 */
const lockCreditCards = (tx: Db, ids: string[]) =>
  tx.$queryRaw`SELECT "id" FROM "CreditCard" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR NO KEY UPDATE`;

/** Soma das despesas gravadas e dos pagamentos de uma fatura. */
const getInvoiceTotals = async (
  db: Db,
  creditCardId: string,
  invoiceMonth: string,
) => {
  const where = { creditCardId, invoiceMonth };
  const [expenses, payments] = await Promise.all([
    db.transaction.aggregate({ where, _sum: { amount: true } }),
    db.invoicePayment.aggregate({ where, _sum: { amount: true } }),
  ]);
  return {
    total: expenses._sum.amount ?? ZERO,
    paid: payments._sum.amount ?? ZERO,
  };
};

/**
 * Devolve a função que diz se a fatura de um mês está travada: fechada ou
 * totalmente paga. Só a aberta pode estar paga sem ter fechado.
 */
export const getInvoiceLock = async (db: Db, card: CreditCard) => {
  const openMonth = getOpenInvoiceMonth(card);
  const { total, paid } = await getInvoiceTotals(db, card.id, openMonth);
  const isOpenInvoicePaid = total.gt(0) && paid.gte(total);
  return (invoiceMonth: string) =>
    invoiceMonth < openMonth ||
    (invoiceMonth === openMonth && isOpenInvoicePaid);
};

/**
 * Impede que uma mudança deixe uma fatura com mais pagamentos do que despesas,
 * já que não há estorno. Deve rodar depois da mudança, na mesma transação.
 */
export const assertInvoicesCoverPayments = async (
  tx: Db,
  creditCardIds: string[],
) => {
  await lockCreditCards(tx, creditCardIds);
  const payments = await tx.invoicePayment.groupBy({
    by: ["creditCardId", "invoiceMonth"],
    where: { creditCardId: { in: creditCardIds } },
  });
  for (const { creditCardId, invoiceMonth } of payments) {
    const { total, paid } = await getInvoiceTotals(
      tx,
      creditCardId,
      invoiceMonth,
    );
    if (paid.gt(total)) {
      throw new HttpError(
        409,
        "A fatura já tem pagamentos, e o total dela não pode ficar menor que o valor pago.",
      );
    }
  }
};

export const payInvoice = (
  db: PrismaClient,
  userId: string,
  creditCardId: string,
  invoiceMonth: string,
  { amount, date }: InvoicePaymentForm,
) =>
  db.$transaction(async (tx) => {
    await lockCreditCards(tx, [creditCardId]);
    const card = await getCreditCard(tx, userId, creditCardId);
    if (getInvoiceStatus(invoiceMonth, card) === InvoiceStatus.FUTURE) {
      throw new HttpError(
        409,
        "Só dá para pagar a fatura depois que ela abre.",
      );
    }

    const { total, paid } = await getInvoiceTotals(
      tx,
      creditCardId,
      invoiceMonth,
    );
    const cents = toCents(amount);
    if (total.sub(paid).mul(100).lt(cents)) {
      throw new HttpError(
        409,
        "O valor é maior que o saldo em aberto da fatura.",
      );
    }
    const payment = await tx.invoicePayment.create({
      data: { userId, creditCardId, invoiceMonth, amount: cents / 100, date },
    });
    return payment.id;
  });

/** Desfaz um pagamento: o valor volta a ficar em aberto na fatura. */
export const undoInvoicePayment = async (
  db: PrismaClient,
  userId: string,
  creditCardId: string,
  invoiceMonth: string,
  id: string,
) => {
  const { count } = await db.invoicePayment.deleteMany({
    where: { id, userId, creditCardId, invoiceMonth },
  });
  if (count === 0) throw new HttpError(404, "Pagamento não encontrado");
};
