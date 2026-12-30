"use client";

import { UserButton } from "@clerk/nextjs";
import {
  ArrowDownUpIcon,
  CreditCardIcon,
  HandCoinsIcon,
  LayoutDashboardIcon,
  RepeatIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_LINKS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/transactions", label: "Transações", icon: ArrowDownUpIcon },
  { href: "/credit-cards", label: "Cartões", icon: CreditCardIcon },
  { href: "/subscriptions", label: "Assinaturas", icon: RepeatIcon },
  { href: "/receivables", label: "A receber", icon: HandCoinsIcon },
];

const getLinkProps = (href: string, pathName: string) => ({
  href,
  // Vale também nas páginas internas, como a de uma conta a receber.
  "aria-current":
    pathName === href || pathName.startsWith(`${href}/`)
      ? ("page" as const)
      : undefined,
});

/** Menu no topo e, abaixo de `lg`, em uma barra fixa no rodapé. */
const Navbar = () => {
  const pathName = usePathname();

  return (
    <>
      <header className="flex items-center justify-between border-b border-solid px-4 py-3 lg:px-8 lg:py-4">
        <div className="flex items-center gap-10">
          <Image
            src="/logo.svg"
            alt="Finance AI"
            width={173}
            height={39}
            className="h-8 w-auto lg:h-[39px]"
          />
          <nav className="hidden items-center gap-10 lg:flex">
            {NAV_LINKS.map(({ href, label }) => (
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
      <nav className="bg-background fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t lg:hidden">
        {NAV_LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            {...getLinkProps(href, pathName)}
            className="text-muted-foreground aria-[current]:text-primary flex h-16 flex-col items-center justify-center gap-1 text-xs aria-[current]:font-bold"
          >
            <Icon size={20} />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
};

export default Navbar;
