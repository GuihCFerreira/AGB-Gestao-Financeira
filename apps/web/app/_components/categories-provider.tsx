"use client";

import {
  type Category,
  CategoryRole,
  isCategoryAllowed,
  type TransactionType,
} from "@agb-finance/shared";
import { createContext, type ReactNode, useContext } from "react";

const CategoriesContext = createContext<Category[] | null>(null);

interface CategoriesProviderProps {
  categories: Category[];
  children: ReactNode;
}

/** Leva as categorias da pessoa aos formulários e filtros da página. */
export const CategoriesProvider = ({
  categories,
  children,
}: CategoriesProviderProps) => (
  <CategoriesContext.Provider value={categories}>
    {children}
  </CategoriesContext.Provider>
);

export const useCategories = () => {
  const categories = useContext(CategoriesContext);
  if (!categories) throw new Error("Falta o CategoriesProvider na página.");
  return categories;
};

/** Categorias que valem para o tipo ou, sem ele, todas. */
export const useCategoryOptions = (type?: TransactionType) =>
  useCategories()
    .filter((category) => !type || isCategoryAllowed(category, type))
    .map(({ id, name }) => ({ value: id, label: name }));

/** A que já vem escolhida. Vazia se a pessoa a excluiu. */
export const useDefaultCategoryId = () =>
  useCategories().find(({ role }) => role === CategoryRole.DEFAULT)?.id ?? "";

/** A dos depósitos e saques dos cofrinhos. */
export const usePiggyBankCategoryId = () =>
  useCategories().find(({ role }) => role === CategoryRole.PIGGY_BANK)?.id;
