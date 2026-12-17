import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/$tenantSlug/")({
  component: RouteComponent,
});

function RouteComponent() {
  const navigate = useNavigate();
  const { tenantSlug } = Route.useParams();
  const documentMetadataServer = useQuery(api.documentMetadata.list, {
    tenantSlug,
  });
  if (documentMetadataServer?.[0]?._id) {
    void navigate({
      to: "/$tenantSlug/$documentMetadataId",
      params: { tenantSlug, documentMetadataId: documentMetadataServer[0]._id },
    });
  }
  return <p className="p-4">welcome to dashboard</p>;
}
