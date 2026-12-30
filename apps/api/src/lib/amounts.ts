import { Prisma } from "@prisma/client";

export const ZERO = new Prisma.Decimal(0);

export const sumAmounts = (items: { amount: Prisma.Decimal }[]) =>
  items.reduce((sum, { amount }) => sum.add(amount), ZERO);
