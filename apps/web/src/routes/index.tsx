import { Navigate, createFileRoute } from "@tanstack/react-router";
import { useConvexAuth, useQuery } from "convex/react";

import Loader from "@syncspace/ui/larger_shared_components/loader";
import { SignInScreen } from "@syncspace/ui/larger_shared_components/sign-in-screen";
import { api } from "@convex/_generated/api";

export const Route = createFileRoute("/")({
  component: HomeComponent,
});

function HomeComponent() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const myUser = useQuery(api.users.myUser, isAuthenticated ? {} : "skip");
  const myTenants = useQuery(api.tenants.myTenants, isAuthenticated ? {} : "skip");

  if (isLoading) {
    return <Loader />;
  }

  if (isAuthenticated) {
    // Signed in, but the Clerk webhook may not have created the user row yet;
    // the query is reactive, so wait here until it shows up.
    if (myUser === undefined || myUser === "USER_NOT_FOUND" || myTenants === undefined) {
      return <Loader />;
    }
    const firstTenant = myTenants[0];
    if (firstTenant === undefined) {
      return <div>No tenants found. Please contact support.</div>;
    }
    return <Navigate to="/$tenantSlug" params={{ tenantSlug: firstTenant.slug }} replace />;
  }

  // Stay on `/` after auth; HomeComponent then routes signed-in users to their tenant.
  return <SignInScreen fallbackRedirectUrl="/" />;
}
