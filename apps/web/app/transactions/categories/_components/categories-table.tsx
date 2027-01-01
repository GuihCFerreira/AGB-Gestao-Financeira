"use client";

import { useCategories } from "@/app/_components/categories-provider";
import DataCard from "@/app/_components/data-card";
import { DataTable } from "@/app/_components/ui/data-table";
import { type Category, CategoryRole } from "@agb-finance/shared";
import type { ColumnDef } from "@tanstack/react-table";
import CategoryActions from "./category-actions";

/** Por que algumas nunca podem ser excluídas. */
const getHint = ({ role }: Category) => {
  if (role === CategoryRole.REIMBURSEMENT) {
    return "Só para depósitos. As contas a receber usam, então não pode ser excluída.";
  }
  if (role === CategoryRole.PIGGY_BANK) {
    return "Não vale para despesas. Os cofrinhos usam, então não pode ser excluída.";
  }
  return null;
};

const columns: ColumnDef<Category>[] = [
  {
    accessorKey: "name",
    header: "Nome",
    cell: ({ row: { original: category } }) => (
      <>
        {category.name}
        {getHint(category) && (
          <p className="text-muted-foreground text-sm">{getHint(category)}</p>
        )}
      </>
    ),
  },
  { accessorKey: "transactionsCount", header: "Lançamentos" },
  { accessorKey: "subscriptionsCount", header: "Assinaturas" },
  {
    accessorKey: "actions",
    header: "",
    cell: ({ row: { original: category } }) => (
      <CategoryActions category={category} />
    ),
  },
];

const CategoriesTable = () => (
  <DataTable
    columns={columns}
    data={useCategories()}
    renderCard={(category) => (
      <DataCard
        title={category.name}
        value=""
        details={[
          `Lançamentos: ${category.transactionsCount}`,
          `Assinaturas: ${category.subscriptionsCount}`,
          getHint(category),
        ]}
        actions={<CategoryActions category={category} />}
      />
    )}
  />
);

export default CategoriesTable;
