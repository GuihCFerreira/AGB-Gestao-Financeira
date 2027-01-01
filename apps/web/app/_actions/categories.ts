"use server";

import {
  type CategoryForm,
  categoryFormSchema,
  categoryIdSchema,
} from "@agb-finance/shared";
import { revalidatePath } from "next/cache";
import { api, returnConflict } from "@/app/_lib/api";

// O nome da categoria aparece em todas as telas.
const revalidateCategories = () => revalidatePath("/", "layout");

export const upsertCategory = async (
  params: CategoryForm,
  categoryId?: string,
) => {
  const data = categoryFormSchema.parse(params);
  const { error } = await returnConflict<unknown>(() =>
    categoryId
      ? api.updateCategory(categoryIdSchema.parse(categoryId), data)
      : api.createCategory(data),
  );
  revalidateCategories();
  return { error };
};

export const deleteCategory = async (categoryId: string) => {
  const result = await returnConflict(() =>
    api.deleteCategory(categoryIdSchema.parse(categoryId)),
  );
  revalidateCategories();
  return result;
};
