"use client";

import { useCategories } from "@/app/_components/categories-provider";
import DataCard from "@/app/_components/data-card";
import { DataTable } from "@/app/_components/ui/data-table";
import { type Category, CategoryRole } from "@finance-ai/shared";
import type { ColumnDef } from "@tanstack/react-table";
import CategoryActions from "./category-actions";

const REIMBURSEMENT_HINT =
  "Só para depósitos. As contas a receber usam, então não pode ser excluída.";

const isReimbursement = ({ role }: Category) =>
  role === CategoryRole.REIMBURSEMENT;

const columns: ColumnDef<Category>[] = [
  {
    accessorKey: "name",
    header: "Nome",
    cell: ({ row: { original: category } }) => (
      <>
        {category.name}
        {isReimbursement(category) && (
          <p className="text-muted-foreground text-sm">{REIMBURSEMENT_HINT}</p>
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
          isReimbursement(category) && REIMBURSEMENT_HINT,
        ]}
        actions={<CategoryActions category={category} />}
      />
    )}
  />
);

export default CategoriesTable;
