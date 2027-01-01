"use client";

import { UserButton } from "@clerk/nextjs";
import {
  ArrowDownUpIcon,
  CreditCardIcon,
  HandCoinsIcon,
  LayoutDashboardIcon,
  MenuIcon,
  PiggyBankIcon,
  RepeatIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog, DialogClose, DialogTrigger } from "./ui/dialog";
import { DrawerContent } from "./ui/drawer";

const MAIN_LINKS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/transactions", label: "Transações", icon: ArrowDownUpIcon },
];
/** No celular, ficam no menu. */
const MENU_LINKS = [
  { href: "/credit-cards", label: "Cartões", icon: CreditCardIcon },
  { href: "/subscriptions", label: "Assinaturas", icon: RepeatIcon },
  { href: "/receivables", label: "A receber", icon: HandCoinsIcon },
  { href: "/piggy-banks", label: "Cofrinhos", icon: PiggyBankIcon },
];

// Vale também nas páginas internas, como a de uma conta a receber.
const isCurrent = (href: string, pathName: string) =>
  pathName === href || pathName.startsWith(`${href}/`);

const getLinkProps = (href: string, pathName: string) => ({
  href,
  "aria-current": isCurrent(href, pathName) ? ("page" as const) : undefined,
});

const TAB_CLASS_NAME =
  "text-muted-foreground aria-[current]:text-primary flex h-16 flex-col items-center justify-center gap-1 text-xs aria-[current]:font-bold";

/** Menu no topo e, abaixo de `lg`, em uma barra fixa no rodapé. */
const Navbar = () => {
  const pathName = usePathname();

  return (
    <>
      <header className="flex items-center justify-between border-b border-solid px-4 py-3 lg:px-8 lg:py-4">
        <div className="flex items-center gap-10">
          <Image
            src="/logo.svg"
            alt="AGB Finance"
            width={201}
            height={39}
            className="h-8 w-auto xl:h-[39px]"
          />
          <nav className="hidden items-center gap-6 lg:flex xl:gap-10">
            {[...MAIN_LINKS, ...MENU_LINKS].map(({ href, label }) => (
              <Link
                key={href}
                {...getLinkProps(href, pathName)}
                className="text-muted-foreground aria-[current]:text-primary aria-[current]:font-bold"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <UserButton
          showName
          appearance={{
            elements: { userButtonOuterIdentifier: "max-sm:!hidden" },
          }}
        />
      </header>
      <nav className="bg-background fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t lg:hidden">
        {MAIN_LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            {...getLinkProps(href, pathName)}
            className={TAB_CLASS_NAME}
          >
            <Icon size={20} />
            {label}
          </Link>
        ))}
        <Dialog>
          <DialogTrigger
            className={TAB_CLASS_NAME}
            aria-current={
              MENU_LINKS.some(({ href }) => isCurrent(href, pathName)) ||
              undefined
            }
          >
            <MenuIcon size={20} />
            Menu
          </DialogTrigger>
          <DrawerContent title="Menu">
            <nav>
              {MENU_LINKS.map(({ href, label, icon: Icon }) => (
                <DialogClose key={href} asChild>
                  <Link
                    {...getLinkProps(href, pathName)}
                    className="aria-[current]:text-primary hover:bg-muted flex h-14 items-center gap-4 rounded-md px-3 aria-[current]:font-bold"
                  >
                    <Icon size={20} />
                    {label}
                  </Link>
                </DialogClose>
              ))}
            </nav>
          </DrawerContent>
        </Dialog>
      </nav>
    </>
  );
};

export default Navbar;
