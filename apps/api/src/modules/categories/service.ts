import {
  type Category,
  type CategoryForm,
  CategoryRole,
  isCategoryAllowed,
  isCategoryDeletable,
  type TransactionType,
} from "@agb-finance/shared";
import type { Prisma, PrismaClient } from "@prisma/client";
import { HttpError } from "../../lib/errors";

type Db = Prisma.TransactionClient;

const INITIAL_CATEGORIES: { name: string; role?: CategoryRole }[] = [
  { name: "Alimentação" },
  { name: "Cofrinho", role: CategoryRole.PIGGY_BANK },
  { name: "Educação" },
  { name: "Entretenimento" },
  { name: "Moradia" },
  { name: "Outros", role: CategoryRole.DEFAULT },
  { name: "Reembolso", role: CategoryRole.REIMBURSEMENT },
  { name: "Salário" },
  { name: "Saúde" },
  { name: "Transporte" },
  { name: "Utilidades" },
];

const usageInclude = {
  _count: { select: { transactions: true, subscriptions: true } },
} satisfies Prisma.CategoryInclude;

/** Cria as categorias iniciais no primeiro acesso de cada pessoa. */
export const ensureCategories = async (db: PrismaClient, userId: string) => {
  // A de reembolso nunca é excluída, então mostra se elas já foram criadas.
  const where = {
    userId_role: { userId, role: CategoryRole.REIMBURSEMENT },
  };
  if (await db.category.findUnique({ where })) return;
  await db.category.createMany({
    data: INITIAL_CATEGORIES.map((category) => ({ ...category, userId })),
    // Dois primeiros acessos podem acontecer ao mesmo tempo.
    skipDuplicates: true,
  });
};

export const getCategories = async (
  db: Db,
  userId: string,
): Promise<Category[]> => {
  const categories = await db.category.findMany({
    where: { userId },
    include: usageInclude,
  });
  return categories
    .map(({ id, name, role, _count }) => ({
      id,
      name,
      role,
      transactionsCount: _count.transactions,
      subscriptionsCount: _count.subscriptions,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
};

/** Confere se a categoria é da pessoa e se vale para o tipo do lançamento. */
export const assertCategory = async (
  db: Db,
  userId: string,
  id: string,
  type: TransactionType,
) => {
  const category = await db.category.findFirst({ where: { id, userId } });
  if (!category) {
    throw new HttpError(409, "Essa categoria não existe mais. Escolha outra.");
  }
  if (!isCategoryAllowed(category, type)) {
    throw new HttpError(
      409,
      category.role === CategoryRole.REIMBURSEMENT
        ? `A categoria ${category.name} só vale para depósitos.`
        : `A categoria ${category.name} não vale para despesas.`,
    );
  }
};

const getCategory = async (db: Db, userId: string, id: string) => {
  const category = await db.category.findFirst({
    where: { id, userId },
    include: usageInclude,
  });
  if (!category) throw new HttpError(404, "Categoria não encontrada");
  return category;
};

const assertNameIsAvailable = async (
  db: Db,
  userId: string,
  name: string,
  ignoredId?: string,
) => {
  const count = await db.category.count({
    where: {
      userId,
      name: { equals: name, mode: "insensitive" },
      id: { not: ignoredId },
    },
  });
  if (count > 0) {
    throw new HttpError(409, "Já existe uma categoria com esse nome.");
  }
};

export const createCategory = (
  db: PrismaClient,
  userId: string,
  { name }: CategoryForm,
) =>
  db.$transaction(async (tx) => {
    await assertNameIsAvailable(tx, userId, name);
    return tx.category.create({ data: { userId, name } });
  });

export const renameCategory = (
  db: PrismaClient,
  userId: string,
  id: string,
  { name }: CategoryForm,
) =>
  db.$transaction(async (tx) => {
    await getCategory(tx, userId, id);
    await assertNameIsAvailable(tx, userId, name, id);
    await tx.category.update({ where: { id }, data: { name } });
  });

export const deleteCategory = (db: PrismaClient, userId: string, id: string) =>
  db.$transaction(async (tx) => {
    const { name, role, _count } = await getCategory(tx, userId, id);
    if (!isCategoryDeletable({ role })) {
      throw new HttpError(
        409,
        `A categoria ${name} é usada pelo sistema e não pode ser excluída.`,
      );
    }
    if (_count.transactions + _count.subscriptions > 0) {
      throw new HttpError(
        409,
        `A categoria ${name} tem lançamentos ou assinaturas e não pode ser excluída.`,
      );
    }
    await tx.category.delete({ where: { id } });
  });
