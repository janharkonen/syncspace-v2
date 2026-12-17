import type { DocumentType } from "@convex/constants";
import type { DocumentDataOf } from "../-types";

/** One PDF a document type can produce, e.g. an offer or an order confirmation. */
export type PdfTemplate<T extends DocumentType> = {
  /** Shown in the preview's document switcher and download button, e.g. "Page". */
  name: string;
  /**
   * Typst source of the document. It reads the output of `toData` from `/data.json`.
   * Set `#set page(fill: white)` so the pages stay white in the preview.
   */
  source: string;
  /** Maps the document data to the JSON the Typst source reads. Must be JSON-serializable. */
  toData: (documentData: DocumentDataOf<T>) => unknown;
};
