import "server-only";

import { auth } from "@clerk/nextjs/server";
import type {
  AiReport,
  AiReportQuota,
  CancelSubscription,
  Category,
  CategoryForm,
  ConfirmPlanMonth,
  CreditCard,
  CreditCardForm,
  Dashboard,
  Invoice,
  InvoicePaymentForm,
  MovePiggyBank,
  Period,
  PiggyBank,
  PiggyBankDetails,
  PiggyBankEntryForm,
  PiggyBankForm,
  PiggyBankPlanForm,
  PiggyBankSummary,
  PurchaseForm,
  PurchaseScope,
  Receivable,
  ReceivableDepositMode,
  ReceivableExpense,
  ReceivableForm,
  ReceivableImpact,
  ReceivablePayment,
  ReceivableUpdate,
  Subscription,
  SubscriptionForm,
  Transaction,
  TransactionForm,
  UpdatePurchase,
  UpdateSubscription,
} from "@agb-finance/shared";
import { getEnv } from "./env";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Vem quando a mudança em uma despesa afeta uma conta a receber. */
    readonly receivableImpact?: ReceivableImpact,
  ) {
    super(message);
  }
}

/**
 * Em produção o Next esconde a mensagem de erros lançados em actions, então os
 * avisos de conflito (nome repetido, lançamento travado) voltam como valor.
 */
export const returnConflict = async <T>(
  action: () => Promise<T>,
): Promise<{
  data?: T;
  error?: string;
  receivableImpact?: ReceivableImpact;
}> => {
  try {
    return { data: await action() };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const { message, receivableImpact } = error;
      return { error: message, receivableImpact };
    }
    throw error;
  }
};

/** Chama a API em nome do usuário logado, usando o token de sessão do Clerk. */
const request = async <T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> => {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) throw new ApiError(401, "Usuário não autenticado");

  const response = await fetch(new URL(path, getEnv().API_URL), {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      payload?.error ?? `A API respondeu com status ${response.status}`,
      payload?.receivableImpact,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
};

/** Leva a escolha do que fazer com a conta a receber que usa a despesa. */
const withReceivableUpdate = (
  path: string,
  receivableUpdate?: ReceivableUpdate,
) =>
  receivableUpdate
    ? `${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams({ receivableUpdate })}`
    : path;

const getPiggyBankPath = (id: string) =>
  `/piggy-banks/${encodeURIComponent(id)}`;
const getReceivablePath = (id: string) =>
  `/receivables/${encodeURIComponent(id)}`;
const getPersonPath = (id: string, personId: string) =>
  `${getReceivablePath(id)}/people/${encodeURIComponent(personId)}`;

export const api = {
  getDashboard: ({ year, month }: Period) =>
    request<Dashboard>(
      "GET",
      `/dashboard?${new URLSearchParams({ year, month })}`,
    ),
  getCategories: () => request<Category[]>("GET", "/categories"),
  createCategory: (body: CategoryForm) =>
    request<{ id: string }>("POST", "/categories", body),
  updateCategory: (id: string, body: CategoryForm) =>
    request<void>("PUT", `/categories/${encodeURIComponent(id)}`, body),
  deleteCategory: (id: string) =>
    request<void>("DELETE", `/categories/${encodeURIComponent(id)}`),
  getTransactions: () => request<Transaction[]>("GET", "/transactions"),
  createTransaction: (body: TransactionForm) =>
    request<Transaction>("POST", "/transactions", body),
  updateTransaction: (
    id: string,
    body: TransactionForm,
    receivableUpdate?: ReceivableUpdate,
  ) =>
    request<void>(
      "PUT",
      withReceivableUpdate(
        `/transactions/${encodeURIComponent(id)}`,
        receivableUpdate,
      ),
      body,
    ),
  settleTransaction: (id: string) =>
    request<void>("POST", `/transactions/${encodeURIComponent(id)}/settle`),
  deleteTransaction: (id: string) =>
    request<void>("DELETE", `/transactions/${encodeURIComponent(id)}`),
  getCreditCards: () => request<CreditCard[]>("GET", "/credit-cards"),
  createCreditCard: (body: CreditCardForm) =>
    request<{ id: string }>("POST", "/credit-cards", body),
  updateCreditCard: (id: string, body: CreditCardForm) =>
    request<void>("PUT", `/credit-cards/${encodeURIComponent(id)}`, body),
  deleteCreditCard: (id: string) =>
    request<void>("DELETE", `/credit-cards/${encodeURIComponent(id)}`),
  getInvoice: (creditCardId: string, month: string) =>
    request<Invoice>(
      "GET",
      `/credit-cards/${encodeURIComponent(creditCardId)}/invoices/${encodeURIComponent(month)}`,
    ),
  payInvoice: (creditCardId: string, month: string, body: InvoicePaymentForm) =>
    request<{ id: string }>(
      "POST",
      `/credit-cards/${encodeURIComponent(creditCardId)}/invoices/${encodeURIComponent(month)}/payments`,
      body,
    ),
  undoInvoicePayment: (creditCardId: string, month: string, id: string) =>
    request<void>(
      "DELETE",
      `/credit-cards/${encodeURIComponent(creditCardId)}/invoices/${encodeURIComponent(month)}/payments/${encodeURIComponent(id)}`,
    ),
  createPurchase: (body: PurchaseForm) =>
    request<{ id: string }>("POST", "/purchases", body),
  updatePurchase: (
    id: string,
    body: UpdatePurchase,
    receivableUpdate?: ReceivableUpdate,
  ) =>
    request<void>(
      "PUT",
      withReceivableUpdate(
        `/purchases/${encodeURIComponent(id)}`,
        receivableUpdate,
      ),
      body,
    ),
  deletePurchase: (
    id: string,
    scope: PurchaseScope,
    receivableUpdate?: ReceivableUpdate,
  ) =>
    request<void>(
      "DELETE",
      withReceivableUpdate(
        `/purchases/${encodeURIComponent(id)}?${new URLSearchParams({ scope })}`,
        receivableUpdate,
      ),
    ),
  getSubscriptions: () => request<Subscription[]>("GET", "/subscriptions"),
  createSubscription: (body: SubscriptionForm) =>
    request<{ id: string }>("POST", "/subscriptions", body),
  updateSubscription: (
    id: string,
    body: UpdateSubscription,
    receivableUpdate?: ReceivableUpdate,
  ) =>
    request<void>(
      "PUT",
      withReceivableUpdate(
        `/subscriptions/${encodeURIComponent(id)}`,
        receivableUpdate,
      ),
      body,
    ),
  cancelSubscription: (id: string, body: CancelSubscription) =>
    request<void>(
      "POST",
      `/subscriptions/${encodeURIComponent(id)}/cancel`,
      body,
    ),
  getReceivables: () => request<Receivable[]>("GET", "/receivables"),
  getReceivable: (id: string) =>
    request<Receivable>("GET", getReceivablePath(id)),
  getLinkableExpenses: () =>
    request<ReceivableExpense[]>("GET", "/receivables/expenses"),
  createReceivable: (body: ReceivableForm) =>
    request<{ id: string }>("POST", "/receivables", body),
  updateReceivable: (id: string, body: ReceivableForm) =>
    request<void>("PUT", getReceivablePath(id), body),
  deleteReceivable: (id: string) =>
    request<void>("DELETE", getReceivablePath(id)),
  removeReceivablePerson: (id: string, personId: string) =>
    request<void>("DELETE", getPersonPath(id, personId)),
  markPersonAsPaid: (id: string, personId: string, body: ReceivablePayment) =>
    request<void>("POST", `${getPersonPath(id, personId)}/payment`, body),
  unmarkPersonAsPaid: (id: string, personId: string) =>
    request<void>("DELETE", `${getPersonPath(id, personId)}/payment`),
  depositReceivable: (id: string, mode: ReceivableDepositMode) =>
    request<void>("POST", `${getReceivablePath(id)}/deposits`, { mode }),
  undoReceivableDeposit: (id: string, depositId: string) =>
    request<void>(
      "DELETE",
      `${getReceivablePath(id)}/deposits/${encodeURIComponent(depositId)}`,
    ),
  getPiggyBanks: () => request<PiggyBank[]>("GET", "/piggy-banks"),
  getPiggyBankSummary: () =>
    request<PiggyBankSummary>("GET", "/piggy-banks/summary"),
  getPiggyBank: (id: string) =>
    request<PiggyBankDetails>("GET", getPiggyBankPath(id)),
  createPiggyBank: (body: PiggyBankForm) =>
    request<{ id: string }>("POST", "/piggy-banks", body),
  updatePiggyBank: (id: string, body: PiggyBankForm) =>
    request<void>("PUT", getPiggyBankPath(id), body),
  deletePiggyBank: (id: string) =>
    request<void>("DELETE", getPiggyBankPath(id)),
  archivePiggyBank: (id: string) =>
    request<void>("POST", `${getPiggyBankPath(id)}/archive`),
  unarchivePiggyBank: (id: string) =>
    request<void>("POST", `${getPiggyBankPath(id)}/unarchive`),
  depositInPiggyBank: (id: string, body: PiggyBankEntryForm) =>
    request<{ id: string }>("POST", `${getPiggyBankPath(id)}/deposits`, body),
  withdrawFromPiggyBank: (id: string, body: PiggyBankEntryForm) =>
    request<{ id: string }>(
      "POST",
      `${getPiggyBankPath(id)}/withdrawals`,
      body,
    ),
  generatePiggyBankPlans: (id: string, body: PiggyBankPlanForm) =>
    request<void>("POST", `${getPiggyBankPath(id)}/plans`, body),
  choosePiggyBankPlan: (id: string, planId: string) =>
    request<void>(
      "POST",
      `${getPiggyBankPath(id)}/plans/${encodeURIComponent(planId)}/choice`,
    ),
  confirmPlanMonth: (id: string, body: ConfirmPlanMonth) =>
    request<void>("POST", `${getPiggyBankPath(id)}/plan/months`, body),
  undoPlanMonth: (id: string, entryId: number) =>
    request<void>("DELETE", `${getPiggyBankPath(id)}/plan/months/${entryId}`),
  deletePiggyBankPlan: (id: string) =>
    request<void>("DELETE", `${getPiggyBankPath(id)}/plan`),
  moveInvestment: (transactionId: string, body: MovePiggyBank) =>
    request<void>(
      "PUT",
      `/transactions/${encodeURIComponent(transactionId)}/piggy-bank`,
      body,
    ),
  getAiReportQuota: () => request<AiReportQuota>("GET", "/ai-reports/quota"),
  createAiReport: (period: Period) =>
    request<AiReport>("POST", "/ai-reports", period),
};
