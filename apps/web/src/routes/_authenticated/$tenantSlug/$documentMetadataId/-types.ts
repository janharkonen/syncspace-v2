import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";
import type { DocumentType } from "@convex/constants";

/** The document data returned by `document.get`, once the document has been found. */
export type DocumentData = Exclude<
  FunctionReturnType<typeof api.document.get>,
  "DOCUMENT_NOT_FOUND"
>;

/** The document data of a single document type, e.g. `DocumentDataOf<"LIST_WITH_CHECKBOXES">`. */
export type DocumentDataOf<T extends DocumentType> = Extract<DocumentData, { documentType: T }>;

/** The row of a single document type, e.g. `RowOf<"LIST_WITH_CHECKBOXES">`. */
export type RowOf<T extends DocumentType> = DocumentDataOf<T>["row2"];

/** Row fields edited locally. A field set to `undefined` is removed from the row. */
export type RowPatch<R> = Partial<R>;

/** Fields of row `R` that hold a plain string. */
export type StringFieldName<R> = {
  [K in keyof R]-?: R[K] extends string | undefined ? K : never;
}[keyof R] &
  string;

/** The value type follows the field name, so a mismatched pair won't compile. */
export type FieldChangeHandler<R> = <K extends keyof R>(fieldName: K, value: R[K]) => void;
