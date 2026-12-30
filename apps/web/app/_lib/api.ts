import "server-only";

import { auth } from "@clerk/nextjs/server";
import type {
  AiReport,
  Dashboard,
  Period,
  Transaction,
  TransactionForm,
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
  deleteTransaction: (id: string) =>
    request<void>("DELETE", `/transactions/${encodeURIComponent(id)}`),
  createAiReport: (period: Period) =>
    request<AiReport>("POST", "/ai-reports", period),
};
