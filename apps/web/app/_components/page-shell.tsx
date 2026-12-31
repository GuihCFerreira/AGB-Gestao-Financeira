import { cn } from "@/app/_lib/utils";
import type { ReactNode } from "react";
import { api } from "../_lib/api";
import { CategoriesProvider } from "./categories-provider";
import Navbar from "./navbar";

interface PageShellProps {
  children: ReactNode;
  className?: string;
}

/** Menu e área de conteúdo das páginas com login. */
const PageShell = async ({ children, className }: PageShellProps) => (
  <>
    <Navbar />
    {/* O espaço extra embaixo é o da barra de navegação do celular. */}
    <main
      className={cn(
        "flex flex-1 flex-col gap-6 p-4 pb-24 sm:p-6 sm:pb-24 lg:min-h-0 lg:overflow-hidden lg:pb-6",
        className,
      )}
    >
      <CategoriesProvider categories={await api.getCategories()}>
        {children}
      </CategoriesProvider>
    </main>
  </>
);

export default PageShell;
