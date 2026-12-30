"use server";

import {
  type CancelSubscription,
  cancelSubscriptionSchema,
  type SubscriptionForm,
  subscriptionFormSchema,
  subscriptionIdSchema,
  type UpdateSubscription,
  updateSubscriptionSchema,
} from "@finance-ai/shared";
import { revalidatePath } from "next/cache";
import { api, ApiError } from "@/app/_lib/api";

const revalidateSubscriptions = () => {
  revalidatePath("/subscriptions");
  revalidatePath("/transactions");
  revalidatePath("/");
};

// Em produção o Next esconde a mensagem de erros lançados, então o aviso de
// lançamento travado precisa voltar como valor.
const returnConflict = async (
  action: () => Promise<void>,
): Promise<{ error?: string }> => {
  try {
    await action();
    return {};
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return { error: error.message };
    }
    throw error;
  } finally {
    revalidateSubscriptions();
  }
};

export const createSubscription = async (params: SubscriptionForm) => {
  await api.createSubscription(subscriptionFormSchema.parse(params));
  revalidateSubscriptions();
};

export const updateSubscription = async (
  id: string,
  params: UpdateSubscription,
) =>
  returnConflict(() =>
    api.updateSubscription(
      subscriptionIdSchema.parse(id),
      updateSubscriptionSchema.parse(params),
    ),
  );

export const cancelSubscription = async (
  id: string,
  params: CancelSubscription,
) =>
  returnConflict(() =>
    api.cancelSubscription(
      subscriptionIdSchema.parse(id),
      cancelSubscriptionSchema.parse(params),
    ),
  );
