import { Navigate, createFileRoute } from "@tanstack/react-router";
import { cn } from "@syncspace/ui/lib/utils";
import { Loader } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useState, useEffect } from "react";
import { Header } from "./-Header";
import {
  PdfPreviewBackdrop,
  PdfPreviewLayer,
  PdfPreviewOpenButton,
  PdfPreviewPanel,
  usePdfPreviewOpen,
} from "./-pdf-preview/PdfPreview";
import { getPdfDocuments } from "./-pdf-preview/templates";
import { ListWithCheckboxesDocument } from "./_list-with-checkboxes/-ListWithCheckboxesDocument";
import type { DocumentData, RowPatch } from "./-types";

export const Route = createFileRoute("/_authenticated/$tenantSlug/$documentMetadataId/")({
  params: {
    parse: (raw) => ({
      ...raw,
      documentMetadataId: raw.documentMetadataId as Id<"documentMetadata">,
    }),
    stringify: (params) => params,
  },
  // Remount when switching documents so unsaved edits don't carry over to the next one
  remountDeps: ({ params }) => params.documentMetadataId,
  component: RouteComponent,
});

const SAVE_DEBOUNCE_MS = 450;

// Row fields edited locally but not saved yet. The route remounts per document,
// so the delta always belongs to the row of the loaded document's type.
type DocumentDataDelta = RowPatch<DocumentData["row2"]>;

function applyDelta<D extends DocumentData>(documentData: D, delta: RowPatch<D["row2"]>): D {
  const row2: Partial<D["row2"]> = { ...documentData.row2, ...delta };
  for (const fieldName of Object.keys(delta) as (keyof D["row2"])[]) {
    if (delta[fieldName] === undefined) delete row2[fieldName];
  }
  return { ...documentData, row2 };
}

// Drops the fields whose saved value is still the latest edit
function withoutSavedFields<R>(delta: RowPatch<R>, savedDelta: RowPatch<R>): RowPatch<R> {
  const next = { ...delta };
  for (const fieldName of Object.keys(savedDelta) as (keyof R)[]) {
    if (Object.is(next[fieldName], savedDelta[fieldName])) delete next[fieldName];
  }
  return next;
}

// Whether any field of the delta differs from the saved row. A field edited back to its
// saved value (e.g. a toggle switched on and off again) is not an unsaved change.
function hasUnsavedFields<R>(delta: RowPatch<R>, row: R): boolean {
  return (Object.keys(delta) as (keyof R)[]).some(
    (fieldName) => !Object.is(delta[fieldName], row[fieldName]),
  );
}

function RouteComponent() {
  const { tenantSlug, documentMetadataId } = Route.useParams();
  // Check the document exists in this tenant before querying it, because `document.get`
  // throws for an unknown id. Query the list first so a document deleted while open is
  // skipped in the same render instead of throwing.
  const documentList = useQuery(api.documentMetadata.list, { tenantSlug });
  const documentExists = documentList?.some((document) => document._id === documentMetadataId);
  const documentDataResult = useQuery(
    api.document.get,
    documentExists ? { documentMetadataId } : "skip",
  );
  const documentNotFound = documentExists === false || documentDataResult === "DOCUMENT_NOT_FOUND";
  const documentDataServer = documentNotFound ? undefined : documentDataResult;
  const updateDocumentData = useMutation(api.document.update);
  const [documentDataDelta, setDocumentDataDelta] = useState<DocumentDataDelta>({});
  const [previewOpen, setPreviewOpen] = usePdfPreviewOpen();
  const hasLocalChanges =
    documentDataServer !== undefined &&
    hasUnsavedFields<DocumentData["row2"]>(documentDataDelta, documentDataServer.row2);

  const patchDocumentData = (patch: DocumentDataDelta) => {
    setDocumentDataDelta((delta) => ({ ...delta, ...patch }));
  };

  useEffect(() => {
    // Still save when the delta only holds fields matching the server: the save clears them
    if (!documentDataServer || Object.keys(documentDataDelta).length === 0) return;
    // Debounce saves so we only write once the user pauses editing
    const timeout = setTimeout(() => {
      const savedDelta = documentDataDelta;
      void updateDocumentData({ document: applyDelta(documentDataServer, savedDelta) }).then(() => {
        // The server data now includes the saved fields, so drop them from the delta
        // unless they were edited again while the save was in flight
        setDocumentDataDelta((delta) =>
          withoutSavedFields<DocumentData["row2"]>(delta, savedDelta),
        );
      });
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [documentDataDelta, documentDataServer, updateDocumentData]);

  // Unknown documents go one level up, to the tenant's document list
  if (documentNotFound) {
    return <Navigate to="/$tenantSlug" params={{ tenantSlug }} replace />;
  }

  if (documentDataServer === undefined) {
    return <Loader />;
  }

  const documentData = applyDelta(documentDataServer, documentDataDelta);
  // Built from the local edits, so the preview follows every keystroke without waiting for saves
  const pdfDocuments = getPdfDocuments(documentData);

  return (
    <div className="relative flex h-full overflow-hidden">
      <div
        className={cn(
          "h-full min-w-0 flex-1 overflow-y-auto transition-[margin] duration-200 ease-in-out motion-reduce:transition-none",
          // Leave room for the floating preview button, like the sidebar's on the left
          pdfDocuments !== null && !previewOpen && "sm:mr-14",
        )}
      >
        <div className="max-w-5xl mx-auto">
          <Header
            status={hasLocalChanges ? "has_local_changes" : "is_synced"}
            actions={
              pdfDocuments !== null ? (
                // On mobile the preview button sits in the header instead of floating
                <PdfPreviewOpenButton
                  open={previewOpen}
                  setOpen={setPreviewOpen}
                  className="sm:hidden"
                />
              ) : null
            }
          />
          <ListWithCheckboxesDocument documentData={documentData} patchRow={patchDocumentData} />
        </div>
      </div>
      {pdfDocuments !== null ? (
        <>
          <PdfPreviewOpenButton
            open={previewOpen}
            setOpen={setPreviewOpen}
            className="absolute top-3 right-3 z-30 max-sm:hidden"
          />
          <PdfPreviewLayer>
            <PdfPreviewBackdrop open={previewOpen} setOpen={setPreviewOpen} />
            <PdfPreviewPanel open={previewOpen} setOpen={setPreviewOpen} documents={pdfDocuments} />
          </PdfPreviewLayer>
        </>
      ) : null}
    </div>
  );
}
