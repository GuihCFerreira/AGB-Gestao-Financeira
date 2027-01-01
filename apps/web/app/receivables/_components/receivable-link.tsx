import { Button } from "@/app/_components/ui/button";
import type { Receivable } from "@agb-finance/shared";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

interface ReceivableLinkProps {
  receivable: Receivable;
}

const ReceivableLink = ({ receivable: { id, name } }: ReceivableLinkProps) => (
  <Button variant="link" className="text-muted-foreground px-0" asChild>
    <Link href={`/receivables/${id}`} aria-label={`Ver conta ${name}`}>
      Ver conta
      <ChevronRightIcon />
    </Link>
  </Button>
);

export default ReceivableLink;
