import { Navigate, createFileRoute } from "@tanstack/react-router";
import { DocumentPage } from "./-DocumentPage";

export const Route = createFileRoute("/_authenticated/$tenantSlug/$documentMetadataId/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { tenantSlug, documentMetadataId } = Route.useParams();
  return (
    <DocumentPage
      // Remount when switching documents so unsaved edits don't carry over to the next one
      key={documentMetadataId}
      documentMetadataId={documentMetadataId}
      // Unknown documents go one level up, to the tenant's document list
      notFound={<Navigate to="/$tenantSlug" params={{ tenantSlug }} replace />}
    />
  );
}
