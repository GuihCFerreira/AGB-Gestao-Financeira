import {
  type Dashboard,
  type DashboardEntry,
  DashboardEntryStatus,
  type DashboardTotals,
  getDueDate,
  getMonthDateRange,
  type Period,
  startOfDay,
  toReferenceMonth,
  TransactionPaymentMethod,
  TransactionType,
} from "@agb-finance/shared";
import { Prisma, type PrismaClient } from "@prisma/client";
import { sumAmounts, ZERO } from "../../lib/amounts";
import { getMyShares } from "../receivables/linked-expense";
import { getForecastUntil } from "../subscriptions/service";

const LAST_TRANSACTIONS_LIMIT = 15;

type Forecast = Awaited<ReturnType<typeof getForecastUntil>>;

const getPercentage = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 100) : 0;

const getTotals = (
  items: { type: TransactionType; amount: Prisma.Decimal }[],
): DashboardTotals => {
  const getTotalByType = (type: TransactionType) =>
    sumAmounts(items.filter((item) => item.type === type)).toNumber();
  return {
    depositsTotal: getTotalByType(TransactionType.DEPOSIT),
    investmentsTotal: getTotalByType(TransactionType.INVESTMENT),
    expensesTotal: getTotalByType(TransactionType.EXPENSE),
  };
};

/**
 * Saldos no fim do mês exibido. Somam desde o início, e por isso a sobra ou a
 * falta de um mês passa para o seguinte.
 */
const getBalances = async (
  db: PrismaClient,
  userId: string,
  period: Period,
  forecast: Forecast,
) => {
  const month = toReferenceMonth(period);
  // As datas são textos AAAA-MM-DD: nenhuma do mês passa do dia 31.
  const lastDay = `${month}-31`;

  /** Receitas menos despesas e investimentos, fora do cartão. */
  const getNetAmount = async (where: Prisma.TransactionWhereInput) => {
    const totals = await db.transaction.groupBy({
      by: ["type"],
      where: { ...where, userId, creditCardId: null },
      _sum: { amount: true },
    });
    return totals.reduce((sum, { type, _sum }) => {
      const amount = _sum.amount ?? ZERO;
      return type === TransactionType.DEPOSIT
        ? sum.add(amount)
        : sum.sub(amount);
    }, ZERO);
  };
  const getPaidTotal = async (where: Prisma.InvoicePaymentWhereInput) => {
    const { _sum } = await db.invoicePayment.aggregate({
      where: { ...where, userId, date: { lte: lastDay } },
      _sum: { amount: true },
    });
    return _sum.amount ?? ZERO;
  };

  const [
    settled,
    pending,
    payments,
    dueInvoices,
    dueInvoicesPayments,
    receivables,
  ] = await Promise.all([
    getNetAmount({ settledOn: { lte: lastDay } }),
    getNetAmount({
      date: { lt: getMonthDateRange(period).lt },
      OR: [{ settledOn: null }, { settledOn: { gt: lastDay } }],
    }),
    // Uma fatura pode ser paga antes do mês em que vence.
    getPaidTotal({}),
    db.transaction.aggregate({
      where: {
        userId,
        creditCardId: { not: null },
        invoiceMonth: { lte: month },
      },
      _sum: { amount: true },
    }),
    getPaidTotal({ invoiceMonth: { lte: month } }),
    // Pendentes e pagos que ainda não viraram depósito.
    db.receivablePerson.aggregate({
      where: { receivable: { userId }, depositId: null },
      _sum: { amount: true },
    }),
  ]);

  const real = settled.sub(payments);
  const openInvoices = (dueInvoices._sum.amount ?? ZERO).sub(
    dueInvoicesPayments,
  );
  const receivablesTotal = receivables._sum.amount ?? ZERO;
  return {
    realBalance: real.toNumber(),
    receivablesTotal: receivablesTotal.toNumber(),
    expectedBalance: real
      .add(pending)
      .sub(openInvoices)
      .sub(sumAmounts(forecast))
      .add(receivablesTotal)
      .toNumber(),
  };
};

/** Um item por pagamento e um único com o que falta pagar de cada fatura. */
const getInvoiceEntries = async (
  db: PrismaClient,
  userId: string,
  month: string,
  expenses: { creditCardId: string | null; amount: Prisma.Decimal }[],
) => {
  const cards = await db.creditCard.findMany({
    where: { userId },
    include: {
      payments: {
        where: { invoiceMonth: month },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  return cards.flatMap((card) => {
    const base = {
      name: `Fatura ${card.name}`,
      type: TransactionType.EXPENSE,
      paymentMethod: TransactionPaymentMethod.CREDIT_CARD,
      invoice: { creditCardId: card.id, month },
    };
    const open = sumAmounts(
      expenses.filter(({ creditCardId }) => creditCardId === card.id),
    ).sub(sumAmounts(card.payments));
    return [
      ...card.payments.map(({ id, amount, date }) => ({
        ...base,
        id,
        amount,
        date: startOfDay(date),
        status: DashboardEntryStatus.SETTLED,
      })),
      ...(open.gt(0)
        ? [
            {
              ...base,
              id: `${card.id}-${month}`,
              amount: open,
              date: getDueDate(month, card),
              status: DashboardEntryStatus.PENDING,
            },
          ]
        : []),
    ];
  });
};

export const getDashboard = async (
  db: PrismaClient,
  userId: string,
  period: Period,
): Promise<Dashboard> => {
  const month = toReferenceMonth(period);
  const [forecast, transactions, savedInvoiceItems] = await Promise.all([
    getForecastUntil(db, userId, month),
    db.transaction.findMany({
      where: { userId, creditCardId: null, date: getMonthDateRange(period) },
      include: { category: true },
      orderBy: { date: "desc" },
    }),
    db.transaction.findMany({
      where: { userId, creditCardId: { not: null }, invoiceMonth: month },
      include: { category: true },
    }),
  ]);
  const monthForecast = forecast.filter((item) => item.month === month);
  const otherForecast = monthForecast.filter((item) => !item.creditCardId);
  const invoiceItems = [
    ...savedInvoiceItems,
    ...monthForecast.filter((item) => item.creditCardId),
  ];
  const [balances, invoiceEntries, myShares] = await Promise.all([
    getBalances(db, userId, period, forecast),
    getInvoiceEntries(db, userId, month, invoiceItems),
    getMyShares(db, userId),
  ]);

  // O gasto sai das despesas da fatura. Os pagamentos só mudam o pendente.
  const items = [...transactions, ...otherForecast, ...invoiceItems];
  const totals = getTotals(items);
  const pendingExpenses = getTotals([
    ...transactions.filter(({ settledOn }) => !settledOn),
    ...otherForecast,
    ...invoiceEntries.filter(
      ({ status }) => status === DashboardEntryStatus.PENDING,
    ),
  ]);

  const entries = [
    ...transactions.slice(0, LAST_TRANSACTIONS_LIMIT).map((transaction) => ({
      ...transaction,
      status: transaction.settledOn
        ? DashboardEntryStatus.SETTLED
        : DashboardEntryStatus.PENDING,
      invoice: null,
    })),
    ...otherForecast.map((item) => ({
      ...item,
      status: DashboardEntryStatus.FORECAST,
      invoice: null,
    })),
    ...invoiceEntries,
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .map((entry): DashboardEntry => ({
      id: entry.id,
      name: entry.name,
      type: entry.type,
      amount: entry.amount.toNumber(),
      paymentMethod: entry.paymentMethod,
      date: entry.date.toISOString(),
      status: entry.status,
      invoice: entry.invoice,
    }));

  const { depositsTotal, investmentsTotal, expensesTotal } = totals;
  const allTypesTotal = depositsTotal + investmentsTotal + expensesTotal;
  // Por categoria, uma despesa dividida conta só pela minha parte.
  const expenses = items
    .filter(({ type }) => type === TransactionType.EXPENSE)
    .map(({ id, category, amount }) => ({
      category,
      amount: new Prisma.Decimal(myShares.get(id) ?? amount),
    }));
  const categoriesTotal = sumAmounts(expenses).toNumber();
  const categories = new Map(
    expenses.map(({ category }) => [category.id, category.name]),
  );

  return {
    ...totals,
    ...balances,
    pendingExpensesTotal: pendingExpenses.expensesTotal,
    typesPercentage: {
      DEPOSIT: getPercentage(depositsTotal, allTypesTotal),
      EXPENSE: getPercentage(expensesTotal, allTypesTotal),
      INVESTMENT: getPercentage(investmentsTotal, allTypesTotal),
    },
    totalExpensePerCategory: [...categories]
      .map(([categoryId, categoryName]) => {
        const totalAmount = sumAmounts(
          expenses.filter(({ category }) => category.id === categoryId),
        ).toNumber();
        return {
          categoryId,
          categoryName,
          totalAmount,
          percentageOfTotal: getPercentage(totalAmount, categoriesTotal),
        };
      })
      .filter(({ totalAmount }) => totalAmount > 0)
      .sort((a, b) => b.totalAmount - a.totalAmount),
    entries,
  };
};
