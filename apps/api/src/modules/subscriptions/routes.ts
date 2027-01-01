import {
  cancelSubscriptionSchema,
  getToday,
  receivableUpdateQuerySchema,
  type Subscription,
  subscriptionFormSchema,
  subscriptionIdSchema,
  updateSubscriptionSchema,
} from "@agb-finance/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import {
  cancelSubscription,
  createSubscription,
  getCurrentTransaction,
  updateSubscription,
} from "./service";

const paramsSchema = z.object({ id: subscriptionIdSchema });

export const subscriptionRoutes: FastifyPluginAsync<AppContext> = async (
  app,
  { db },
) => {
  app.get("/subscriptions", async ({ userId }): Promise<Subscription[]> => {
    const subscriptions = await db.subscription.findMany({
      where: { userId },
      include: { creditCard: true, category: true },
      // As ativas vêm primeiro.
      orderBy: [
        { canceledAt: { sort: "desc", nulls: "first" } },
        { day: "asc" },
      ],
    });
    const currentTransactions = await Promise.all(
      subscriptions.map((subscription) =>
        getCurrentTransaction(db, subscription),
      ),
    );
    return subscriptions.map((subscription, index) => ({
      id: subscription.id,
      name: subscription.name,
      amount: subscription.amount.toNumber(),
      day: subscription.day,
      categoryId: subscription.categoryId,
      categoryName: subscription.category.name,
      chargeToCreditCard: subscription.chargeToCreditCard,
      creditCardId: subscription.creditCardId,
      endDate: subscription.endDate,
      isEnded: Boolean(
        subscription.endDate && subscription.endDate < getToday(),
      ),
      canceledAt: subscription.canceledAt?.toISOString() ?? null,
      currentTransaction: currentTransactions[index]
        ? { isLocked: currentTransactions[index].isLocked }
        : null,
    }));
  });

  app.post("/subscriptions", async ({ userId, body }, reply) => {
    const data = subscriptionFormSchema.parse(body);
    const id = await createSubscription(db, userId, data);
    return reply.code(201).send({ id });
  });

  app.put("/subscriptions/:id", async (request, reply) => {
    const { userId, params, query, body } = request;
    const { id } = paramsSchema.parse(params);
    const { receivableUpdate } = receivableUpdateQuerySchema.parse(query);
    const data = updateSubscriptionSchema.parse(body);
    await updateSubscription(db, userId, id, data, receivableUpdate);
    return reply.code(204).send();
  });

  app.post(
    "/subscriptions/:id/cancel",
    async ({ userId, params, body }, reply) => {
      const { id } = paramsSchema.parse(params);
      const data = cancelSubscriptionSchema.parse(body);
      await cancelSubscription(db, userId, id, data);
      return reply.code(204).send();
    },
  );
};
