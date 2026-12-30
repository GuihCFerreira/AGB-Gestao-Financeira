import {
  type Dashboard,
  getMonthDateRange,
  TransactionType,
} from "@finance-ai/shared";
import type { PrismaClient } from "@prisma/client";
import { serializeTransaction } from "../transactions/serialize";

const LAST_TRANSACTIONS_LIMIT = 15;

const getPercentage = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 100) : 0;

export const getDashboard = async (
  db: PrismaClient,
  userId: string,
  month: string,
): Promise<Dashboard> => {
  const where = { userId, date: getMonthDateRange(month) };
  const [totalsPerType, expensesPerCategory, lastTransactions] =
    await Promise.all([
      db.transaction.groupBy({
        by: ["type"],
        where,
        _sum: { amount: true },
      }),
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

  const getTotalByType = (type: TransactionType) =>
    Number(
      totalsPerType.find((total) => total.type === type)?._sum.amount ?? 0,
    );
  const depositsTotal = getTotalByType(TransactionType.DEPOSIT);
  const investmentsTotal = getTotalByType(TransactionType.INVESTMENT);
  const expensesTotal = getTotalByType(TransactionType.EXPENSE);
  const transactionsTotal = depositsTotal + investmentsTotal + expensesTotal;

  return {
    balance: depositsTotal - investmentsTotal - expensesTotal,
    depositsTotal,
    investmentsTotal,
    expensesTotal,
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
