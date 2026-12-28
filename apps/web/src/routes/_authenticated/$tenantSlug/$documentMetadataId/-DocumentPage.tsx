import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Button } from "@syncspace/ui/components/button";
import Loader from "@syncspace/ui/larger_shared_components/loader";
import type { OptimisticLocalStore } from "convex/browser";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Header } from "./-Header";
import { ListRow } from "./-ListRow";
import { SettingsDialog } from "./-SettingsDialog";

const SAVE_DEBOUNCE_MS = 450;
/** The localStorage value, under the document's id, when its unchecked rows are shown first. */
const REARRANGE_UNCHECKED = "rearrange unchecked";

type DocumentData = Exclude<FunctionReturnType<typeof api.document.get>, "DOCUMENT_NOT_FOUND">;

/** An item added on this page. Its `itemId` is null until the server has saved it. */
type NewItem = { key: string; order: number; itemId: Id<"documentData"> | null };

/**
 * A document's list. Visitors, who aren't members of its tenant, see it only when it's public,
 * and without the settings.
 */
export function DocumentPage({
  documentMetadataId,
  isVisitor = false,
  notFound,
}: {
  /** Any string, since it comes from the URL. */
  documentMetadataId: string;
  isVisitor?: boolean;
  /** Shown when the document doesn't exist or the viewer has no access to it. */
  notFound: ReactNode;
}) {
  const document = useQuery(api.document.get, { documentMetadataId });
  if (document === undefined) {
    return <Loader />;
  }
  if (document === "DOCUMENT_NOT_FOUND") {
    return notFound;
  }
  return (
    <DocumentContent
      documentMetadataId={documentMetadataId as Id<"documentMetadata">}
      document={document}
      isVisitor={isVisitor}
    />
  );
}

/** Shows a change to the items right away, before the server has saved it. */
function patchItems(
  store: OptimisticLocalStore,
  documentMetadataId: string,
  patch: (items: DocumentData["items"]) => DocumentData["items"],
) {
  const document = store.getQuery(api.document.get, { documentMetadataId });
  if (document && document !== "DOCUMENT_NOT_FOUND") {
    const items = patch(document.items);
    store.setQuery(api.document.get, { documentMetadataId }, { ...document, items });
  }
}

function showSaveError(error: unknown) {
  console.error("Failed to save the list:", error);
  toast.error("Saving the change failed");
}

function DocumentContent({
  documentMetadataId,
  document,
  isVisitor,
}: {
  documentMetadataId: Id<"documentMetadata">;
  document: DocumentData;
  isVisitor: boolean;
}) {
  const [newItems, setNewItems] = useState<NewItem[]>([]);
  // Texts edited here but not saved yet, by row key
  const [textEdits, setTextEdits] = useState<Record<string, string>>({});
  // Kept in this browser only. Visitors have no settings to turn it off with, so it's off for them.
  const [uncheckedFirst, setUncheckedFirst] = useState(
    () => !isVisitor && localStorage.getItem(documentMetadataId) === REARRANGE_UNCHECKED,
  );
  const addItem = useMutation(api.document.addItem);
  const saveText = useMutation(api.document.updateItem);
  const saveChecked = useMutation(api.document.updateItem).withOptimisticUpdate(
    (store, { itemId, checked = false }) =>
      patchItems(store, documentMetadataId, (items) =>
        items.map((item) => (item._id === itemId ? { ...item, checked } : item)),
      ),
  );
  const removeItem = useMutation(api.document.removeItem).withOptimisticUpdate(
    (store, { itemId }) =>
      patchItems(store, documentMetadataId, (items) => items.filter((item) => item._id !== itemId)),
  );

  const moveItem = useMutation(api.document.moveItem).withOptimisticUpdate(
    (store, { itemId, previousItemId }) =>
      patchItems(store, documentMetadataId, (items) => {
        const from = items.findIndex((item) => item._id === itemId);
        if (from === -1) return items;
        const previousIndex = items.findIndex((item) => item._id === previousItemId);
        // Moving down shifts the items above the new place up by one
        const to = previousIndex < from ? previousIndex + 1 : previousIndex;
        return arrayMove(items, from, to).map((item, index) => ({ ...item, order: index + 1 }));
      }),
  );
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (Object.keys(textEdits).length === 0) return;
    // Debounce saves so we only write once the user pauses editing
    const timeout = setTimeout(() => {
      for (const [key, text] of Object.entries(textEdits)) {
        const newItem = newItems.find((item) => item.key === key);
        const itemId = newItem ? newItem.itemId : (key as Id<"documentData">);
        // Still being added: this effect runs again when `newItems` gets the id
        if (itemId === null) continue;
        void saveText({ itemId, text }).then(
          () =>
            // The server data now has the text, unless it was edited again during the save
            setTextEdits((edits) => {
              if (edits[key] !== text) return edits;
              const { [key]: _saved, ...rest } = edits;
              return rest;
            }),
          showSaveError,
        );
      }
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [textEdits, newItems, saveText]);

  const rows = [
    ...document.items.map(({ _id, ...item }) => ({
      ...item,
      itemId: _id as Id<"documentData"> | null,
      // An item added here keeps its first key, so its input keeps the focus once it's saved
      key: newItems.find((newItem) => newItem.itemId === _id)?.key ?? _id,
    })),
    ...newItems
      .filter((newItem) => newItem.itemId === null)
      .map((newItem) => ({ ...newItem, checked: false, text: "" })),
  ]
    .map((row) => ({ ...row, text: textEdits[row.key] ?? row.text }))
    .sort((a, b) => a.order - b.order);
  const doneCount = rows.filter((row) => row.checked !== false).length;
  // Only changes how the rows are shown here: their saved order stays the same for everyone
  const shownRows = uncheckedFirst
    ? [
        ...rows.filter((row) => row.checked === false),
        ...rows.filter((row) => row.checked !== false),
      ]
    : rows;

  const listRef = useRef<HTMLDivElement>(null);
  // Each row's place and checkbox after the previous render, by row key
  const previousRows = useRef(new Map<string, { top: number; isChecked: boolean }>());
  useLayoutEffect(() => {
    const previous = previousRows.current;
    const elements = [...(listRef.current?.children ?? [])] as HTMLElement[];
    const current = new Map(
      shownRows.map((row, index) => [
        row.key,
        // offsetTop ignores transforms, so drags and running animations don't affect it
        { top: elements[index]?.offsetTop ?? 0, isChecked: row.checked !== false },
      ]),
    );
    previousRows.current = current;
    // With unchecked rows first, checking or unchecking a row slides it and the rows it passes to
    // their new places. Other moves aren't animated here: dnd-kit already animates drags.
    if (
      !uncheckedFirst ||
      ![...current].some(
        ([key, { isChecked }]) => previous.has(key) && previous.get(key)?.isChecked !== isChecked,
      ) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    [...current].forEach(([key, { top }], index) => {
      const distance = (previous.get(key)?.top ?? top) - top;
      if (distance === 0) return;
      elements[index]?.animate(
        { transform: [`translateY(${distance}px)`, "translateY(0)"] },
        // "add" keeps the movement smooth when another row is checked before this one has settled
        { duration: 400, easing: "cubic-bezier(0.3, 0, 0.1, 1)", composite: "add" },
      );
    });
  });

  /** `index` is a place in `rows`, not in `shownRows`. */
  function addItemAt(index: number) {
    const previousOrder = rows[index - 1]?.order;
    const nextOrder = rows[index]?.order;
    // The first row's order can be zero or negative, so the top is one below it, not half of it
    const order =
      nextOrder === undefined
        ? (previousOrder ?? 0) + 1
        : previousOrder === undefined
          ? nextOrder - 1
          : (previousOrder + nextOrder) / 2;
    const key = `new-${Date.now()}-${Math.random()}`;
    setNewItems((items) => [...items, { key, order, itemId: null }]);
    addItem({ documentMetadataId, order }).then(
      (itemId) =>
        setNewItems((items) =>
          items.map((item) => (item.key === key ? { ...item, itemId } : item)),
        ),
      (error) => {
        setNewItems((items) => items.filter((item) => item.key !== key));
        setTextEdits(({ [key]: _failed, ...rest }) => rest);
        showSaveError(error);
      },
    );
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const from = shownRows.findIndex((row) => row.key === active.id);
    const to = shownRows.findIndex((row) => row.key === over?.id);
    const movedRow = shownRows[from];
    if (!movedRow?.itemId || to === -1 || from === to) return;
    // Rows still being added have no id yet, so go below the closest saved one. With unchecked
    // rows first, checked and unchecked rows are only ordered among themselves.
    const canGoBelow = (row: (typeof rows)[number]) =>
      row.itemId !== null &&
      (!uncheckedFirst || (row.checked === false) === (movedRow.checked === false));
    const previousRow = arrayMove(shownRows, from, to).slice(0, to).findLast(canGoBelow);
    // Dragged past the end of its own group, so it's still in the same place
    if (previousRow === shownRows.slice(0, from).findLast(canGoBelow)) return;
    moveItem({ itemId: movedRow.itemId, previousItemId: previousRow?.itemId ?? null }).catch(
      showSaveError,
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Header
        name={document.name}
        itemCount={rows.length}
        status={
          Object.keys(textEdits).length > 0 || newItems.some((item) => item.itemId === null)
            ? "has_local_changes"
            : "is_synced"
        }
        actions={
          isVisitor ? null : (
            <SettingsDialog
              documentMetadataId={documentMetadataId}
              isPublic={document.public}
              checkedOptions={document.checked}
              uncheckedFirst={uncheckedFirst}
              onUncheckedFirstChange={(value) => {
                setUncheckedFirst(value);
                if (value) {
                  localStorage.setItem(documentMetadataId, REARRANGE_UNCHECKED);
                } else {
                  localStorage.removeItem(documentMetadataId);
                }
              }}
            />
          )
        }
        // On mobile the sidebar's open button floats over the header's left edge
        className={isVisitor ? undefined : "pl-16 sm:pl-4"}
      />
      <div className="m-4">
        <div className="glass w-full rounded-xl p-4 text-card-foreground ring-1 ring-foreground/10 sm:p-6 dark:ring-white/10">
          {rows.length === 0 ? (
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
                  {doneCount} / {rows.length} done
                </span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none"
                    style={{ width: `${(doneCount / rows.length) * 100}%` }}
                  />
                </div>
              </div>

              <div className="mb-3">
                <Button type="button" variant="outline" size="sm" onClick={() => addItemAt(0)}>
                  <Plus aria-hidden />
                  Add item
                </Button>
              </div>

              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                // Rows only move up and down
                modifiers={[({ transform }) => ({ ...transform, x: 0 })]}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={shownRows.map((row) => row.key)}
                  strategy={verticalListSortingStrategy}
                >
                  <div ref={listRef} className="flex flex-col gap-2">
                    {shownRows.map(({ key, itemId, checked, text }, index) => (
                      <ListRow
                        key={key}
                        sortableId={key}
                        position={index + 1}
                        text={text}
                        checked={checked}
                        checkedOptions={document.checked}
                        isSaved={itemId !== null}
                        onTextChange={(value) =>
                          setTextEdits((edits) => ({ ...edits, [key]: value }))
                        }
                        onCheckedChange={(value) => {
                          if (itemId) saveChecked({ itemId, checked: value }).catch(showSaveError);
                        }}
                        onEnter={() => addItemAt(rows.findIndex((row) => row.key === key) + 1)}
                        onRemove={() => {
                          if (!itemId) return;
                          setTextEdits(({ [key]: _removed, ...rest }) => rest);
                          removeItem({ itemId }).catch(showSaveError);
                        }}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>

              <div className="mt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addItemAt(rows.length)}
                >
                  <Plus aria-hidden />
                  Add item
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
