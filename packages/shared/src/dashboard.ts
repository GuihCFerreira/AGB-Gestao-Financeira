import type {
  TransactionCategory,
  TransactionPaymentMethod,
  TransactionType,
} from "./transaction";

export type TransactionPercentagePerType = Record<TransactionType, number>;

export interface TotalExpensePerCategory {
  category: TransactionCategory;
  totalAmount: number;
  percentageOfTotal: number;
}

export interface DashboardTotals {
  depositsTotal: number;
  investmentsTotal: number;
  expensesTotal: number;
}

export const DashboardEntryStatus = {
  /** Já conta no saldo real. */
  SETTLED: "SETTLED",
  /** Em aberto. */
  PENDING: "PENDING",
  /** Previsão de uma assinatura, ainda sem lançamento gravado. */
  FORECAST: "FORECAST",
} as const;
export type DashboardEntryStatus =
  (typeof DashboardEntryStatus)[keyof typeof DashboardEntryStatus];

/** Item da lista da home. As compras do cartão entram pela fatura. */
export interface DashboardEntry {
  id: string;
  name: string;
  type: TransactionType;
  amount: number;
  paymentMethod: TransactionPaymentMethod;
  date: string;
  status: DashboardEntryStatus;
  /** Preenchido nos pagamentos e no valor em aberto de uma fatura. */
  invoice: { creditCardId: string; month: string } | null;
}

/**
 * Os totais somam o mês inteiro, pago ou não. O cartão conta no mês do
 * vencimento da fatura, pelas despesas dela, e nunca pelos pagamentos.
 */
export interface Dashboard extends DashboardTotals {
  /** Quanto dos totais ainda não foi pago. Depósitos nunca ficam pendentes. */
  pending: Omit<DashboardTotals, "depositsTotal">;
  /** O que já foi recebido menos o que já foi pago, desde o início. */
  realBalance: number;
  /**
   * Saldo real com tudo o que está pendente até o fim do mês exibido, mais o que
   * falta receber.
   */
  expectedBalance: number;
  /** Contas a receber ainda não lançadas. Não têm data, então valem para todo mês. */
  receivablesTotal: number;
  typesPercentage: TransactionPercentagePerType;
  /** Nas despesas de uma conta a receber, conta só a minha parte. */
  totalExpensePerCategory: TotalExpensePerCategory[];
  entries: DashboardEntry[];
}
