import "server-only";

import { auth } from "@clerk/nextjs/server";
import type {
  AiReport,
  CancelSubscription,
  CreditCard,
  CreditCardForm,
  Dashboard,
  Invoice,
  InvoicePaymentForm,
  Period,
  PurchaseForm,
  PurchaseScope,
  Subscription,
  SubscriptionForm,
  Transaction,
  TransactionForm,
  UpdatePurchase,
  UpdateSubscription,
} from "@finance-ai/shared";
import { getEnv } from "./env";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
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
): Promise<{ data?: T; error?: string }> => {
  try {
    return { data: await action() };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return { error: error.message };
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
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
};

export const api = {
  getDashboard: ({ year, month }: Period) =>
    request<Dashboard>(
      "GET",
      `/dashboard?${new URLSearchParams({ year, month })}`,
    ),
  getTransactions: () => request<Transaction[]>("GET", "/transactions"),
  createTransaction: (body: TransactionForm) =>
    request<Transaction>("POST", "/transactions", body),
  updateTransaction: (id: string, body: TransactionForm) =>
    request<void>("PUT", `/transactions/${encodeURIComponent(id)}`, body),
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
  updatePurchase: (id: string, body: UpdatePurchase) =>
    request<void>("PUT", `/purchases/${encodeURIComponent(id)}`, body),
  deletePurchase: (id: string, scope: PurchaseScope) =>
    request<void>(
      "DELETE",
      `/purchases/${encodeURIComponent(id)}?${new URLSearchParams({ scope })}`,
    ),
  getSubscriptions: () => request<Subscription[]>("GET", "/subscriptions"),
  createSubscription: (body: SubscriptionForm) =>
    request<{ id: string }>("POST", "/subscriptions", body),
  updateSubscription: (id: string, body: UpdateSubscription) =>
    request<void>("PUT", `/subscriptions/${encodeURIComponent(id)}`, body),
  cancelSubscription: (id: string, body: CancelSubscription) =>
    request<void>(
      "POST",
      `/subscriptions/${encodeURIComponent(id)}/cancel`,
      body,
    ),
  createAiReport: (period: Period) =>
    request<AiReport>("POST", "/ai-reports", period),
};
