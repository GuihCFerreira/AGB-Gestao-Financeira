"use client";

import { upsertCategory } from "@/app/_actions/categories";
import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/_components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import { runAction } from "@/app/_utils/run-action";
import {
  type Category,
  type CategoryForm as CategoryFormValues,
  categoryFormSchema,
} from "@agb-finance/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

interface CategoryFormProps {
  category?: Category;
  onSaved: () => void;
}

const CategoryForm = ({ category, onSaved }: CategoryFormProps) => {
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: category?.name ?? "" },
  });

  const onSubmit = async (data: CategoryFormValues) => {
    const isSaved = await runAction(() => upsertCategory(data, category?.id), {
      success: `Categoria ${category ? "atualizada" : "adicionada"} com sucesso!`,
      error: "Erro ao salvar categoria.",
    });
    if (isSaved) onSaved();
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nome</FormLabel>
              <FormControl>
                <Input placeholder="Ex.: Pets" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <DialogFooter className="flex-row justify-end max-sm:[&>button]:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button disabled={form.formState.isSubmitting}>
            {category ? "Atualizar" : "Adicionar"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

interface UpsertCategoryButtonProps {
  /** Sem ela, o diálogo cria uma nova categoria. */
  category?: Category;
}

const UpsertCategoryButton = ({ category }: UpsertCategoryButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {category ? (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label={`Editar ${category.name}`}
            title={`Editar ${category.name}`}
          >
            <PencilIcon />
          </Button>
        ) : (
          <Button className="rounded-full font-bold">
            Nova categoria
            <PlusIcon />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {category ? "Atualizar" : "Criar"} categoria
          </DialogTitle>
          <DialogDescription>
            {category
              ? "O novo nome vale também para o que já foi lançado."
              : "Ela fica disponível em todos os formulários."}
          </DialogDescription>
        </DialogHeader>
        <CategoryForm category={category} onSaved={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
};

export default UpsertCategoryButton;
