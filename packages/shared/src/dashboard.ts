import type {
  Transaction,
  TransactionCategory,
  TransactionType,
} from "./transaction";

export type TransactionPercentagePerType = Record<TransactionType, number>;

export interface TotalExpensePerCategory {
  category: TransactionCategory;
  totalAmount: number;
  percentageOfTotal: number;
}

export interface DashboardTotals {
  balance: number;
  depositsTotal: number;
  investmentsTotal: number;
  expensesTotal: number;
}

/** Os totais somam o mês inteiro: o que já foi realizado e o que é previsto. */
export interface Dashboard extends DashboardTotals {
  /** Quanto dos totais vem de lançamentos previstos. */
  planned: DashboardTotals;
  typesPercentage: TransactionPercentagePerType;
  totalExpensePerCategory: TotalExpensePerCategory[];
  lastTransactions: Transaction[];
}
