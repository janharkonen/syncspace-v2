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

export const listWithCheckboxesDataRowOld = v.object({
  listItems: v.array(
    v.object({
      checked: v.boolean(),
      text: v.string(),
    }),
  ),
});

export type ListWithCheckboxesDataRowOld = Infer<typeof listWithCheckboxesDataRowOld>;

export const listWithCheckboxesDataRow = v.record(
  v.string(),
  v.object({
    checked: v.boolean(),
    text: v.string(),
    order: v.number(),
  }),
);

export type ListWithCheckboxesDataRow = Infer<typeof listWithCheckboxesDataRow>;
