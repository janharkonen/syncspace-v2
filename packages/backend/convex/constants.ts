import { v, type Infer, type Validator } from "convex/values";

export const DOCUMENT_TYPES = ["LIST_WITH_CHECKBOXES"] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const documentTypes = v.union(...DOCUMENT_TYPES.map((type) => v.literal(type)));

export function documentTypeLiteral<const T extends DocumentType>(type: T) {
  return v.literal(type);
}

type DocumentTypeValidator = Validator<{ documentType: DocumentType }, "required", any>;

type DocumentTypeOf<T> = T extends Validator<{ documentType: infer T }, any, any> ? T : never;

// Replaces every member whose document type already appeared earlier in the tuple with
// an error string, so the duplicate member fails to type-check.
type CheckUniqueDocumentTypes<T extends readonly unknown[], Seen = never> = T extends readonly [
  infer Head,
  ...infer Rest,
]
  ? [
      [DocumentTypeOf<Head>] extends [Seen]
        ? `Duplicate document type "${DocumentTypeOf<Head> & string}"`
        : Head,
      ...CheckUniqueDocumentTypes<Rest, Seen | DocumentTypeOf<Head>>,
    ]
  : [];

// Like v.union, but each member must be an object with a distinct `documentType`.
export function documentTypeUnion<
  const T extends [DocumentTypeValidator, ...DocumentTypeValidator[]],
>(members: T & CheckUniqueDocumentTypes<T>) {
  return v.union(...(members as T));
}

const listWithCheckboxesItem = v.object({
  checked: v.boolean(),
  text: v.string(),
  order: v.number(),
});

export const listWithCheckboxesDataRow = v.record(v.string(), listWithCheckboxesItem);

export type ListWithCheckboxesDataRow = Infer<typeof listWithCheckboxesDataRow>;

// Only the edited fields of the edited items, keyed by item id. `null` deletes the item
// (Convex strips `undefined` from arguments, so it can't mark a deletion).
export const listWithCheckboxesRowPatch = v.record(
  v.string(),
  v.union(listWithCheckboxesItem.partial(), v.null()),
);

export type ListWithCheckboxesRowPatch = Infer<typeof listWithCheckboxesRowPatch>;

// Used by the `update` mutation and by the client for its unsaved edits, so both agree on
// the result.
export function applyRowPatch(
  row: ListWithCheckboxesDataRow,
  rowPatch: ListWithCheckboxesRowPatch,
): ListWithCheckboxesDataRow {
  const next = { ...row };
  for (const [id, itemPatch] of Object.entries(rowPatch)) {
    if (itemPatch === null) {
      delete next[id];
      continue;
    }
    const { checked, text, order } = { ...next[id], ...itemPatch };
    // A partial patch to a missing item means someone else deleted the item: it stays deleted
    if (checked === undefined || text === undefined || order === undefined) continue;
    next[id] = { checked, text, order };
  }
  return next;
}
