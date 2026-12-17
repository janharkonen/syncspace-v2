import type { DocumentType } from "@convex/constants";
import type { DocumentData } from "../-types";
import type { TypstJob } from "./protocol";
import type { PdfTemplate } from "./types";

/**
 * The PDFs (1–3) each document type can produce, in the order the preview lists them. Types
 * without templates (`[]`) have no preview. Add templates next to the type's document form,
 * e.g. `_list-with-checkboxes/-pdf/`.
 */
const PDF_TEMPLATES: { [T in DocumentType]: PdfTemplate<T>[] } = {
  LIST_WITH_CHECKBOXES: [],
};

/** One PDF of the document: its name and the Typst job that renders it. */
export type PdfDocument = {
  name: string;
  job: TypstJob;
};

/** The PDFs of the document, or `null` if its type has no templates. */
export function getPdfDocuments(documentData: DocumentData): PdfDocument[] | null {
  // The templates are looked up by the data's own type, which TS can't correlate through the union
  const templates = PDF_TEMPLATES[documentData.documentType] as PdfTemplate<DocumentType>[];
  if (templates.length === 0) return null;
  return templates.map((template) => ({
    name: template.name,
    job: {
      source: template.source,
      // Guard against int64 fields a template forgot to map: JSON.stringify throws on bigint
      data: JSON.stringify(template.toData(documentData), (_key, value) =>
        typeof value === "bigint" ? value.toString() : value,
      ),
    },
  }));
}
