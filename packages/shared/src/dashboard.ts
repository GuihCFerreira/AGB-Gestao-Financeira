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

export interface Dashboard {
  balance: number;
  depositsTotal: number;
  investmentsTotal: number;
  expensesTotal: number;
  typesPercentage: TransactionPercentagePerType;
  totalExpensePerCategory: TotalExpensePerCategory[];
  lastTransactions: Transaction[];
}
