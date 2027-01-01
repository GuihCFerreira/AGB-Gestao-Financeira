import { formatReferenceMonth } from "@agb-finance/shared";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "./ui/button";

interface MonthNavigationProps {
  /** `AAAA-MM` */
  month: string;
  previous: { href: string; label: string };
  next: { href: string; label: string };
  children?: ReactNode;
}

/** Mês exibido, com setas para o anterior e o próximo. */
const MonthNavigation = ({
  month,
  previous,
  next,
  children,
}: MonthNavigationProps) => (
  <div className="flex items-center justify-between gap-2 max-sm:w-full">
    <Button variant="ghost" size="icon" asChild>
      <Link href={previous.href} aria-label={previous.label}>
        <ChevronLeftIcon />
      </Link>
    </Button>
    <h2 className="w-52 text-center text-lg font-bold first-letter:uppercase">
      {formatReferenceMonth(month)}
    </h2>
    <Button variant="ghost" size="icon" asChild>
      <Link href={next.href} aria-label={next.label}>
        <ChevronRightIcon />
      </Link>
    </Button>
    {children}
  </div>
);

export default MonthNavigation;
