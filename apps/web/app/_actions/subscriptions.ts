"use server";

import {
  type CancelSubscription,
  cancelSubscriptionSchema,
  type ReceivableUpdate,
  receivableUpdateQuerySchema,
  type SubscriptionForm,
  subscriptionFormSchema,
  subscriptionIdSchema,
  type UpdateSubscription,
  updateSubscriptionSchema,
} from "@agb-finance/shared";
import { revalidatePath } from "next/cache";
import { api, returnConflict } from "@/app/_lib/api";

const revalidateSubscriptions = () => {
  revalidatePath("/subscriptions");
  revalidatePath("/credit-cards");
  revalidatePath("/transactions");
  revalidatePath("/receivables", "layout");
  revalidatePath("/");
};

export const createSubscription = async (params: SubscriptionForm) => {
  const result = await returnConflict(() =>
    api.createSubscription(subscriptionFormSchema.parse(params)),
  );
  revalidateSubscriptions();
  return result;
};

export const updateSubscription = async (
  id: string,
  params: UpdateSubscription,
  receivableUpdate?: ReceivableUpdate,
) => {
  const result = await returnConflict(() =>
    api.updateSubscription(
      subscriptionIdSchema.parse(id),
      updateSubscriptionSchema.parse(params),
      receivableUpdateQuerySchema.parse({ receivableUpdate }).receivableUpdate,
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
