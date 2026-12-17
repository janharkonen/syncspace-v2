import { CloudCheck, PenLine } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@syncspace/ui/lib/utils";

export type SaveStatus = "has_local_changes" | "is_synced";

const statusConfig: Record<
  SaveStatus,
  {
    label: string;
    Icon: LucideIcon;
    className: string;
    iconClassName?: string;
  }
> = {
  has_local_changes: {
    label: "Unsaved",
    Icon: PenLine,
    className:
      "bg-amber-500/10 text-amber-700 ring-amber-600/30 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/40",
  },
  is_synced: {
    label: "Synced",
    Icon: CloudCheck,
    className:
      "bg-slate-500/10 text-slate-600 ring-slate-500/25 dark:bg-slate-400/10 dark:text-slate-300 dark:ring-slate-400/30",
  },
};

export function StatusChip({ status }: { status: SaveStatus }) {
  const { label, Icon, className, iconClassName } = statusConfig[status];

  return (
    <div
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors",
        className,
      )}
    >
      <Icon aria-hidden className={cn("size-3.5", iconClassName)} />
      {label}
    </div>
  );
}
