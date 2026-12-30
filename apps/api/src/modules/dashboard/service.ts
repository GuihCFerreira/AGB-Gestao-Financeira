import {
  type Dashboard,
  type DashboardTotals,
  getMonthDateRange,
  getPlannedStart,
  type Period,
  TransactionCategory,
  TransactionType,
} from "@finance-ai/shared";
import { Prisma, type PrismaClient } from "@prisma/client";
import { getForecast } from "../subscriptions/service";
import { serializeTransaction } from "../transactions/serialize";

const LAST_TRANSACTIONS_LIMIT = 15;

const getPercentage = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 100) : 0;

const sumAmounts = (items: { amount: Prisma.Decimal }[]) =>
  items.reduce((sum, { amount }) => sum.add(amount), new Prisma.Decimal(0));

const getTotals = async (
  db: PrismaClient,
  where: Prisma.TransactionWhereInput,
  forecastExpenses: Prisma.Decimal,
): Promise<DashboardTotals> => {
  const totalsPerType = await db.transaction.groupBy({
    by: ["type"],
    where,
    _sum: { amount: true },
  });
  const getTotalByType = (type: TransactionType) =>
    Number(
      totalsPerType.find((total) => total.type === type)?._sum.amount ?? 0,
    );
  const depositsTotal = getTotalByType(TransactionType.DEPOSIT);
  const investmentsTotal = getTotalByType(TransactionType.INVESTMENT);
  const expensesTotal = forecastExpenses
    .add(getTotalByType(TransactionType.EXPENSE))
    .toNumber();
  return {
    balance: depositsTotal - investmentsTotal - expensesTotal,
    depositsTotal,
    investmentsTotal,
    expensesTotal,
  };
};

export const getDashboard = async (
  db: PrismaClient,
  userId: string,
  period: Period,
): Promise<Dashboard> => {
  const where = { userId, date: getMonthDateRange(period) };
  const forecast = await getForecast(db, userId, period);
  const forecastExpenses = sumAmounts(forecast);
  const [totals, planned, savedExpensesPerCategory, savedTransactions] =
    await Promise.all([
      getTotals(db, where, forecastExpenses),
      getTotals(
        db,
        { ...where, AND: { date: { gte: getPlannedStart() } } },
        forecastExpenses,
      ),
      db.transaction.groupBy({
        by: ["category"],
        where: { ...where, type: TransactionType.EXPENSE },
        _sum: { amount: true },
      }),
      db.transaction.findMany({
        where,
        orderBy: { date: "desc" },
        take: LAST_TRANSACTIONS_LIMIT,
      }),
    ]);

  const expensesPerCategory = Object.values(TransactionCategory)
    .map((category) => ({
      category,
      totalAmount: sumAmounts(
        forecast.filter((item) => item.category === category),
      )
        .add(
          savedExpensesPerCategory.find((item) => item.category === category)
            ?._sum.amount ?? 0,
        )
        .toNumber(),
    }))
    .filter(({ totalAmount }) => totalAmount > 0)
    .sort((a, b) => b.totalAmount - a.totalAmount);
  const lastTransactions = [...savedTransactions, ...forecast]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, LAST_TRANSACTIONS_LIMIT);

  const { depositsTotal, investmentsTotal, expensesTotal } = totals;
  const transactionsTotal = depositsTotal + investmentsTotal + expensesTotal;

  return {
    ...totals,
    planned,
    typesPercentage: {
      DEPOSIT: getPercentage(depositsTotal, transactionsTotal),
      EXPENSE: getPercentage(expensesTotal, transactionsTotal),
      INVESTMENT: getPercentage(investmentsTotal, transactionsTotal),
    },
    totalExpensePerCategory: expensesPerCategory.map(
      ({ category, totalAmount }) => ({
        category,
        totalAmount,
        percentageOfTotal: getPercentage(totalAmount, expensesTotal),
      }),
    ),
    lastTransactions: lastTransactions.map(serializeTransaction),
  };
};
