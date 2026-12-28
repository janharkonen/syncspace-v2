import { Navigate, Outlet, createFileRoute, useParams } from "@tanstack/react-router";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";

import Loader from "@syncspace/ui/larger_shared_components/loader";

import { DocumentPage } from "./$tenantSlug/$documentMetadataId/-DocumentPage";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

function AuthLayout() {
  const { documentMetadataId } = useParams({ strict: false });
  return (
    <>
      <Authenticated>
        <Outlet />
      </Authenticated>
      <Unauthenticated>
        {documentMetadataId ? (
          // A public document is open to anyone with the link, but only the list itself
          <DocumentPage
            key={documentMetadataId}
            documentMetadataId={documentMetadataId}
            isVisitor
            notFound={<Navigate to="/" replace />}
          />
        ) : (
          <Navigate to="/" replace />
        )}
      </Unauthenticated>
      <AuthLoading>
        <Loader />
      </AuthLoading>
    </>
  );
}
