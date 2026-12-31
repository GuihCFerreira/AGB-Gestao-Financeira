import PageShell from "@/app/_components/page-shell";
import { Button } from "@/app/_components/ui/button";
import { ScrollArea } from "@/app/_components/ui/scroll-area";
import { auth } from "@clerk/nextjs/server";
import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import CategoriesTable from "./_components/categories-table";
import UpsertCategoryButton from "./_components/upsert-category-button";

const CategoriesPage = async () => {
  const { userId } = await auth();
  if (!userId) redirect("/login");

  return (
    <PageShell>
      <div className="flex w-full flex-wrap items-end justify-between gap-3 max-sm:[&>button]:grow">
        <div className="space-y-1">
          <Button
            variant="link"
            className="text-muted-foreground h-auto p-0"
            asChild
          >
            <Link href="/transactions">
              <ChevronLeftIcon />
              Transações
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">Categorias</h1>
          <p className="text-muted-foreground text-sm">
            Só dá para excluir as que não têm lançamentos nem assinaturas.
          </p>
        </div>
        <UpsertCategoryButton />
      </div>
      <ScrollArea className="h-full">
        <CategoriesTable />
      </ScrollArea>
    </PageShell>
  );
};

export default CategoriesPage;
