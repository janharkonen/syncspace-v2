import { Button } from "@syncspace/ui/components/button";
import { Checkbox } from "@syncspace/ui/components/checkbox";
import { Input } from "@syncspace/ui/components/input";
import { cn } from "@syncspace/ui/lib/utils";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ListWithCheckboxesRowPatch } from "@convex/constants";
import type { DocumentDataOf } from "../-types";

export function ListWithCheckboxesDocument({
  documentData,
  patchRow,
}: {
  documentData: DocumentDataOf<"LIST_WITH_CHECKBOXES">;
  patchRow: (patch: ListWithCheckboxesRowPatch) => void;
}) {
  // The row is an unordered record of items by id: `order` decides the position of each item.
  // Items added by two clients at once can share an order, so fall back to the id.
  const items = Object.entries(documentData.row).sort(
    ([idA, a], [idB, b]) => a.order - b.order || idA.localeCompare(idB),
  );
  const completedCount = items.filter(([, item]) => item.checked).length;
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocusIdRef = useRef<string | null>(null);

  useEffect(() => {
    const focusId = pendingFocusIdRef.current;
    if (focusId === null) return;
    pendingFocusIdRef.current = null;
    inputRefs.current[focusId]?.focus();
  }, [items.length]);

  const addItemAt = (index: number) => {
    const newId = crypto.randomUUID();
    const patch: ListWithCheckboxesRowPatch = {
      [newId]: { checked: false, text: "", order: index },
    };
    // Make room for the new item, patching only the items whose order changes
    items.forEach(([id, item], i) => {
      const order = i < index ? i : i + 1;
      if (item.order !== order) patch[id] = { order };
    });
    pendingFocusIdRef.current = newId;
    patchRow(patch);
  };

  return (
    <div className="m-4">
      <div className="glass w-full rounded-xl p-4 text-card-foreground ring-1 ring-foreground/10 sm:p-6 dark:ring-white/10">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">No items yet</p>
            <Button type="button" variant="outline" size="sm" onClick={() => addItemAt(0)}>
              <Plus aria-hidden />
              Add item
            </Button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center gap-3">
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {completedCount} / {items.length} done
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none"
                  style={{ width: `${(completedCount / items.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {items.map(([id, item], index) => (
                <div key={id} className="group flex items-center gap-3">
                  <Checkbox
                    checked={item.checked}
                    aria-label={
                      item.text
                        ? `Mark "${item.text}" as ${item.checked ? "incomplete" : "complete"}`
                        : `Toggle item ${index + 1}`
                    }
                    className="size-9 cursor-pointer rounded-lg bg-input-background after:inset-0 data-checked:bg-red-100 data-checked:text-red-950 dark:bg-input-background dark:data-checked:bg-red-300 [&_svg]:size-6 [&_svg]:stroke-3"
                    onCheckedChange={(checked) => patchRow({ [id]: { checked } })}
                  />
                  <Input
                    ref={(node) => {
                      inputRefs.current[id] = node;
                    }}
                    type="text"
                    value={item.text}
                    placeholder="List item..."
                    aria-label={`Item ${index + 1}`}
                    className={cn(
                      "h-9 flex-1 px-3 text-base transition-[color,opacity,border-color] md:text-sm",
                      item.checked &&
                        "text-muted-foreground line-through decoration-muted-foreground/70 opacity-65 focus-visible:opacity-100",
                    )}
                    onChange={(event) => patchRow({ [id]: { text: event.target.value } })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addItemAt(index + 1);
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete item ${index + 1}`}
                    className="size-9 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:text-destructive dark:hover:bg-destructive/15"
                    onClick={() => patchRow({ [id]: null })}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="mt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addItemAt(items.length)}
              >
                <Plus aria-hidden />
                Add item
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
