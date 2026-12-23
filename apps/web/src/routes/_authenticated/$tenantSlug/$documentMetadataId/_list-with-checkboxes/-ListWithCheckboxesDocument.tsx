import { Button } from "@syncspace/ui/components/button";
import { Checkbox } from "@syncspace/ui/components/checkbox";
import { Input } from "@syncspace/ui/components/input";
import { cn } from "@syncspace/ui/lib/utils";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { DocumentDataOf, RowOf, RowPatch } from "../-types";

type ListWithCheckboxesRow = RowOf<"LIST_WITH_CHECKBOXES">;

export function ListWithCheckboxesDocument({
  documentData,
  patchRow,
}: {
  documentData: DocumentDataOf<"LIST_WITH_CHECKBOXES">;
  patchRow: (patch: RowPatch<ListWithCheckboxesRow>) => void;
}) {
  const items = documentData.row2.listItems;
  const completedCount = items.filter((item) => item.checked).length;
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pendingFocusIndexRef = useRef<number | null>(null);

  useEffect(() => {
    const focusIndex = pendingFocusIndexRef.current;
    if (focusIndex === null) return;
    pendingFocusIndexRef.current = null;
    inputRefs.current[focusIndex]?.focus();
  }, [items.length]);

  const addItemAt = (index: number) => {
    const nextItems = [...items];
    nextItems.splice(index, 0, { checked: false, text: "" });
    pendingFocusIndexRef.current = index;
    patchRow({ listItems: nextItems });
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
              {items.map((item, index) => (
                <div key={index} className="group flex items-center gap-3">
                  <Checkbox
                    checked={item.checked}
                    aria-label={
                      item.text
                        ? `Mark "${item.text}" as ${item.checked ? "incomplete" : "complete"}`
                        : `Toggle item ${index + 1}`
                    }
                    className="size-9 cursor-pointer rounded-lg bg-input-background after:inset-0 data-checked:bg-red-100 data-checked:text-red-950 dark:bg-input-background dark:data-checked:bg-red-300 [&_svg]:size-6 [&_svg]:stroke-3"
                    onCheckedChange={(checked) =>
                      patchRow({
                        listItems: items.map((row, i) => (i === index ? { ...row, checked } : row)),
                      })
                    }
                  />
                  <Input
                    ref={(node) => {
                      inputRefs.current[index] = node;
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
                    onChange={(event) =>
                      patchRow({
                        listItems: items.map((row, i) =>
                          i === index ? { ...row, text: event.target.value } : row,
                        ),
                      })
                    }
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
                    onClick={() => patchRow({ listItems: items.filter((_, i) => i !== index) })}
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
