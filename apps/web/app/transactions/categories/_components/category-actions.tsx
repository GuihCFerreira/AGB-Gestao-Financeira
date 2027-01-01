import { deleteCategory } from "@/app/_actions/categories";
import ConfirmButton from "@/app/_components/confirm-button";
import { runAction } from "@/app/_utils/run-action";
import { type Category, isCategoryDeletable } from "@agb-finance/shared";
import { TrashIcon } from "lucide-react";
import UpsertCategoryButton from "./upsert-category-button";

interface CategoryActionsProps {
  category: Category;
}

const CategoryActions = ({ category }: CategoryActionsProps) => {
  const { id, name, transactionsCount, subscriptionsCount } = category;
  const canDelete =
    isCategoryDeletable(category) &&
    transactionsCount + subscriptionsCount === 0;

  return (
    <div className="flex justify-end">
      <UpsertCategoryButton category={category} />
      {canDelete && (
        <ConfirmButton
          icon={TrashIcon}
          label={`Excluir ${name}`}
          title={`Excluir a categoria ${name}?`}
          description="Ela não tem lançamentos nem assinaturas. Essa ação não pode ser desfeita."
          confirmLabel="Excluir categoria"
          onConfirm={() =>
            runAction(() => deleteCategory(id), {
              success: "Categoria excluída com sucesso!",
              error: "Erro ao excluir categoria.",
            })
          }
        />
      )}
    </div>
  );
};

export default CategoryActions;
