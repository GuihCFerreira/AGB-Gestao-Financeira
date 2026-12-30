import {
  cancelSubscriptionSchema,
  getToday,
  type Subscription,
  subscriptionFormSchema,
  subscriptionIdSchema,
  updateSubscriptionSchema,
} from "@finance-ai/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { AppContext } from "../../app";
import {
  cancelSubscription,
  generateTransactions,
  getCurrentReferenceMonth,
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
      include: {
        transactions: {
          where: { referenceMonth: getCurrentReferenceMonth() },
          select: { isLocked: true },
        },
      },
      // As ativas vêm primeiro.
      orderBy: [
        { canceledAt: { sort: "desc", nulls: "first" } },
        { day: "asc" },
      ],
    });
    return subscriptions.map((subscription) => ({
      id: subscription.id,
      name: subscription.name,
      amount: subscription.amount.toNumber(),
      day: subscription.day,
      category: subscription.category,
      chargeToCreditCard: subscription.chargeToCreditCard,
      endDate: subscription.endDate,
      isEnded: Boolean(
        subscription.endDate && subscription.endDate < getToday(),
      ),
      canceledAt: subscription.canceledAt?.toISOString() ?? null,
      currentTransaction: subscription.transactions[0] ?? null,
    }));
  });

  app.post("/subscriptions", async ({ userId, body }, reply) => {
    const data = subscriptionFormSchema.parse(body);
    const { id } = await db.subscription.create({
      data: { ...data, userId, nextMonth: getCurrentReferenceMonth() },
    });
    await generateTransactions(db, userId);
    return reply.code(201).send({ id });
  });

  app.put("/subscriptions/:id", async ({ userId, params, body }, reply) => {
    const { id } = paramsSchema.parse(params);
    const data = updateSubscriptionSchema.parse(body);
    await updateSubscription(db, userId, id, data);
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
