import {
  type Dashboard,
  type DashboardTotals,
  getMonthDateRange,
  getPlannedStart,
  type Period,
  TransactionType,
} from "@finance-ai/shared";
import type { Prisma, PrismaClient } from "@prisma/client";
import { serializeTransaction } from "../transactions/serialize";

const LAST_TRANSACTIONS_LIMIT = 15;

const getPercentage = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 100) : 0;

const getTotals = async (
  db: PrismaClient,
  where: Prisma.TransactionWhereInput,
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
  const expensesTotal = getTotalByType(TransactionType.EXPENSE);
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
  const [totals, planned, expensesPerCategory, lastTransactions] =
    await Promise.all([
      getTotals(db, where),
      getTotals(db, { ...where, AND: { date: { gte: getPlannedStart() } } }),
      db.transaction.groupBy({
        by: ["category"],
        where: { ...where, type: TransactionType.EXPENSE },
        _sum: { amount: true },
        orderBy: { _sum: { amount: "desc" } },
      }),
      db.transaction.findMany({
        where,
        orderBy: { date: "desc" },
        take: LAST_TRANSACTIONS_LIMIT,
      }),
    ]);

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
    totalExpensePerCategory: expensesPerCategory.map(({ category, _sum }) => {
      const totalAmount = Number(_sum.amount ?? 0);
      return {
        category,
        totalAmount,
        percentageOfTotal: getPercentage(totalAmount, expensesTotal),
      };
    }),
    lastTransactions: lastTransactions.map(serializeTransaction),
  };
};
