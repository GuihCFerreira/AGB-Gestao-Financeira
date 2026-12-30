import type { ReactNode } from "react";

interface DataCardProps {
  title: string;
  value: string;
  /** Textos secundários. Os vazios são ignorados. */
  details: (string | false | null | undefined)[];
  status?: ReactNode;
  actions?: ReactNode;
}

/** Linha de uma `DataTable` no celular. */
const DataCard = ({
  title,
  value,
  details,
  status,
  actions,
}: DataCardProps) => (
  <div className="space-y-1">
    <div className="flex items-start justify-between gap-3 font-bold">
      <p className="min-w-0 break-words">{title}</p>
      <p className="shrink-0">{value}</p>
    </div>
    <p className="text-muted-foreground text-sm">
      {details.filter(Boolean).join(" · ")}
    </p>
    <div className="flex min-h-10 items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">{status}</div>
      {actions}
    </div>
  </div>
);

export default DataCard;
