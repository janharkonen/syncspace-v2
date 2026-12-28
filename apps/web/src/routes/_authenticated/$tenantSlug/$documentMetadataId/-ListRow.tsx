import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@syncspace/ui/components/button";
import { Checkbox } from "@syncspace/ui/components/checkbox";
import { Textarea } from "@syncspace/ui/components/textarea";
import { cn } from "@syncspace/ui/lib/utils";
import { Check, GripVertical, Trash2 } from "lucide-react";

export function ListRow({
  sortableId,
  position,
  text,
  checked,
  checkedOptions,
  isSaved,
  onTextChange,
  onCheckedChange,
  onEnter,
  onRemove,
}: {
  /** This row's id in the surrounding SortableContext. */
  sortableId: string;
  /** 1 for the first row. */
  position: number;
  text: string;
  /** false when unchecked; the name when checked by name. */
  checked: boolean | string;
  /** "boolean" for a plain checkbox, or the names a click goes through one by one. */
  checkedOptions: "boolean" | string[];
  /** False while a new item is on its way to the server. */
  isSaved: boolean;
  onTextChange: (text: string) => void;
  onCheckedChange: (checked: boolean | string) => void;
  onEnter: () => void;
  onRemove: () => void;
}) {
  // After the last name comes unchecked. Unchecked, or a name that's no longer an option, isn't
  // found (-1), so the first name comes after it.
  const nextChecked =
    checkedOptions === "boolean"
      ? checked === false
      : (checkedOptions[checkedOptions.findIndex((name) => name === checked) + 1] ?? false);
  // Items keep their name if the document is switched to plain checkboxes, but don't show it
  const checkedName = checkedOptions !== "boolean" && typeof checked === "string" ? checked : null;

  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sortableId, disabled: !isSaved });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // items-start keeps the drag handle, checkbox and delete button lined up with the first
      // line when the text wraps and the field grows taller
      className={cn("group flex items-start gap-3", isDragging && "relative z-10 opacity-80")}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        disabled={!isSaved}
        aria-label={`Move item ${position}`}
        // touch-none lets a finger drag the row instead of scrolling the page. The ::after makes
        // the touch area bigger than the dots.
        className="relative -mr-2 -ml-2 flex h-9 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/60 transition-colors outline-none select-none [-webkit-touch-callout:none] group-hover:text-muted-foreground after:absolute after:-inset-y-1 after:-right-1 after:-left-3 focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-ring active:cursor-grabbing disabled:cursor-default"
      >
        <GripVertical aria-hidden className="size-4 shrink-0" />
      </button>
      <Checkbox
        checked={checked !== false}
        disabled={!isSaved}
        title={checkedName ?? undefined}
        aria-label={(text || `Item ${position}`) + (checkedName ? `, ${checkedName}` : "")}
        className={cn(
          "size-9 shrink-0 cursor-pointer rounded-lg bg-input-background after:inset-0 data-checked:bg-red-100 data-checked:text-red-950 dark:bg-input-background dark:data-checked:bg-red-300 [&_svg]:stroke-3",
          checkedName ? "[&_svg]:size-3.5" : "[&_svg]:size-6",
        )}
        onCheckedChange={() => onCheckedChange(nextChecked)}
      >
        {checkedName ? (
          <span className="flex items-center gap-px text-sm font-bold select-none">
            <Check aria-hidden />
            {[...checkedName][0]?.toUpperCase()}
          </span>
        ) : undefined}
      </Checkbox>
      <Textarea
        value={text}
        placeholder="List item..."
        aria-label={`Item ${position}`}
        // A row is only mounted unsaved right after it was added here
        autoFocus={!isSaved}
        rows={1}
        className={cn(
          // min-h-9 matches the old single-line input; field-sizing-content grows with wraps
          "min-h-9 flex-1 px-3 py-1.5 text-base transition-[color,opacity,border-color] md:text-sm",
          checked !== false &&
            "text-muted-foreground line-through decoration-muted-foreground/70 opacity-65 focus-visible:opacity-100",
        )}
        onChange={(event) => onTextChange(event.target.value)}
        onKeyDown={(event) => {
          // Enter still adds the next item; wrapping is soft-wrap, not a literal newline
          if (event.key === "Enter") {
            event.preventDefault();
            onEnter();
          }
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={!isSaved}
        aria-label={`Delete item ${position}`}
        className="size-9 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:text-destructive dark:hover:bg-destructive/15"
        onClick={onRemove}
      >
        <Trash2 aria-hidden className="size-4" />
      </Button>
    </div>
  );
}
