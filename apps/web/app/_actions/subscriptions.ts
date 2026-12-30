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
import { api, returnConflict } from "@/app/_lib/api";

const revalidateSubscriptions = () => {
  revalidatePath("/subscriptions");
  revalidatePath("/credit-cards");
  revalidatePath("/transactions");
  revalidatePath("/");
};

export const createSubscription = async (params: SubscriptionForm) => {
  await api.createSubscription(subscriptionFormSchema.parse(params));
  revalidateSubscriptions();
};

export const updateSubscription = async (
  id: string,
  params: UpdateSubscription,
) => {
  const result = await returnConflict(() =>
    api.updateSubscription(
      subscriptionIdSchema.parse(id),
      updateSubscriptionSchema.parse(params),
    ),
  );
  revalidateSubscriptions();
  return result;
};

export const cancelSubscription = async (
  id: string,
  params: CancelSubscription,
) => {
  const result = await returnConflict(() =>
    api.cancelSubscription(
      subscriptionIdSchema.parse(id),
      cancelSubscriptionSchema.parse(params),
    ),
  );
  revalidateSubscriptions();
  return result;
};
