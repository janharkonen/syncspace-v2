import type { ReactNode } from "react";
import { StatusChip, type SaveStatus } from "./-StatusChip";

export function Header({
  name,
  itemCount,
  status,
  actions,
}: {
  name: string;
  itemCount: number;
  status: SaveStatus;
  actions?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-10 border-b border-border/40 bg-background/95 backdrop-blur-sm">
      {/* On mobile the sidebar open button floats over the header's left edge. */}
      <div className="flex items-center justify-between gap-4 py-3 pr-4 pl-16 sm:pl-4">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">{name}</h1>
          <p className="text-xs text-muted-foreground">{itemCount} kohtaa</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StatusChip status={status} />
          {actions}
        </div>
      </div>
    </div>
  );
}
