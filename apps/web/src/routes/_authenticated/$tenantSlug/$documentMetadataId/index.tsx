import { Navigate, createFileRoute } from "@tanstack/react-router";
import { Loader } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useState, useEffect } from "react";
import { Header } from "./-Header";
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
type DocumentDataDelta = RowPatch<DocumentData["row"]>;

function applyDelta<D extends DocumentData>(documentData: D, delta: RowPatch<D["row"]>): D {
  const row: Partial<D["row"]> = { ...documentData.row, ...delta };
  for (const fieldName of Object.keys(delta) as (keyof D["row"])[]) {
    if (delta[fieldName] === undefined) delete row[fieldName];
  }
  return { ...documentData, row };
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
  const hasLocalChanges =
    documentDataServer !== undefined &&
    hasUnsavedFields<DocumentData["row"]>(documentDataDelta, documentDataServer.row);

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
        setDocumentDataDelta((delta) => withoutSavedFields<DocumentData["row"]>(delta, savedDelta));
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

  return (
    <div className="mx-auto max-w-5xl">
      <Header status={hasLocalChanges ? "has_local_changes" : "is_synced"} />
      <ListWithCheckboxesDocument documentData={documentData} patchRow={patchDocumentData} />
    </div>
  );
}
