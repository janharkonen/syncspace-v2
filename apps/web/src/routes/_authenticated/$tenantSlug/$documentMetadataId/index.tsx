import { Navigate, createFileRoute } from "@tanstack/react-router";
import { cn } from "@syncspace/ui/lib/utils";
import { Loader } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  applyRowPatch,
  type ListWithCheckboxesDataRow,
  type ListWithCheckboxesRowPatch,
} from "@convex/constants";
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

// Adds newer edits to the delta, field by field
function mergeDelta(delta: ListWithCheckboxesRowPatch, patch: ListWithCheckboxesRowPatch) {
  const next = { ...delta };
  for (const [id, itemPatch] of Object.entries(patch)) {
    next[id] = itemPatch === null ? null : { ...next[id], ...itemPatch };
  }
  return next;
}

// Drops the fields whose saved value is still the latest edit
function withoutSavedFields(
  delta: ListWithCheckboxesRowPatch,
  savedDelta: ListWithCheckboxesRowPatch,
) {
  const next = { ...delta };
  for (const [id, savedItem] of Object.entries(savedDelta)) {
    const item = next[id];
    if (!item || !savedItem) {
      if (item === savedItem) delete next[id];
      continue;
    }
    const unsavedItem = { ...item };
    for (const fieldName of Object.keys(savedItem) as (keyof typeof savedItem)[]) {
      if (Object.is(item[fieldName], savedItem[fieldName])) delete unsavedItem[fieldName];
    }
    if (Object.keys(unsavedItem).length === 0) delete next[id];
    else next[id] = unsavedItem;
  }
  return next;
}

// Whether any field of the delta differs from the saved row. A field edited back to its
// saved value (e.g. a toggle switched on and off again) is not an unsaved change.
function hasUnsavedFields(delta: ListWithCheckboxesRowPatch, row: ListWithCheckboxesDataRow) {
  return Object.entries(delta).some(([id, item]) => {
    if (item === null) return id in row;
    return (Object.keys(item) as (keyof typeof item)[]).some(
      (fieldName) => !Object.is(item[fieldName], row[id]?.[fieldName]),
    );
  });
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
  // Fields edited locally but not saved yet
  const [documentDataDelta, setDocumentDataDelta] = useState<ListWithCheckboxesRowPatch>({});
  const [previewOpen, setPreviewOpen] = usePdfPreviewOpen();
  const hasLocalChanges =
    documentDataServer !== undefined && hasUnsavedFields(documentDataDelta, documentDataServer.row);

  const patchDocumentData = (patch: ListWithCheckboxesRowPatch) => {
    setDocumentDataDelta((delta) => mergeDelta(delta, patch));
  };

  useEffect(() => {
    // Still save when the delta only holds fields matching the server: the save clears them
    if (Object.keys(documentDataDelta).length === 0) return;
    // Debounce saves so we only write once the user pauses editing
    const timeout = setTimeout(() => {
      const savedDelta = documentDataDelta;
      void updateDocumentData({ documentMetadataId, rowPatch: savedDelta }).then(() => {
        // The server data now includes the saved fields, so drop them from the delta
        // unless they were edited again while the save was in flight
        setDocumentDataDelta((delta) => withoutSavedFields(delta, savedDelta));
      });
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [documentDataDelta, documentMetadataId, updateDocumentData]);

  // Unknown documents go one level up, to the tenant's document list
  if (documentNotFound) {
    return <Navigate to="/$tenantSlug" params={{ tenantSlug }} replace />;
  }

  if (documentDataServer === undefined) {
    return <Loader />;
  }

  const documentData = {
    ...documentDataServer,
    row: applyRowPatch(documentDataServer.row, documentDataDelta),
  };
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
