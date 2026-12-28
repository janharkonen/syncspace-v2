import { cn } from "@syncspace/ui/lib/utils";
import type { ReactNode } from "react";
import { StatusChip, type SaveStatus } from "./-StatusChip";

export function Header({
  name,
  itemCount,
  status,
  actions,
  className,
}: {
  name: string;
  itemCount: number;
  status: SaveStatus;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className="sticky top-0 z-10 border-b border-border/40 bg-background/95 backdrop-blur-sm">
      <div className={cn("flex items-center justify-between gap-4 px-4 py-3", className)}>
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
