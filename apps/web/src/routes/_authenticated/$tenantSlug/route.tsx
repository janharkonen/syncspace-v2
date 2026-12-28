import { Navigate, Outlet, createFileRoute, useParams } from "@tanstack/react-router";
import { cn } from "@syncspace/ui/lib/utils";
import { useQuery } from "convex/react";
import { useEffect, useState } from "react";

import Loader from "@syncspace/ui/larger_shared_components/loader";
import { api } from "@convex/_generated/api";

import { DocumentPage } from "./$documentMetadataId/-DocumentPage";
import { Sidebar, SidebarBackdrop, SidebarOpenButton, isMobileSidebarViewport } from "./-sidebar";

export const Route = createFileRoute("/_authenticated/$tenantSlug")({
  component: TenantLayout,
});

function TenantLayout() {
  // Open by default on desktop, closed on mobile where it overlays the content.
  const [sidebarOpen, setSidebarOpen] = useState(() => !isMobileSidebarViewport());

  // Close the mobile overlay with Escape.
  useEffect(() => {
    if (!sidebarOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && isMobileSidebarViewport()) {
        setSidebarOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen]);

  const { tenantSlug } = Route.useParams();
  const { documentMetadataId } = useParams({ strict: false });
  const myTenants = useQuery(api.tenants.myTenants);
  const currentTenant = myTenants?.find((tenant) => tenant.slug === tenantSlug);

  // Tenants the user isn't linked to go to the user's first tenant, except their public
  // documents, which show only the list like they do for people who aren't signed in.
  if (myTenants !== undefined && currentTenant === undefined) {
    const firstTenant = myTenants[0];
    const redirect =
      firstTenant === undefined ? (
        <Navigate to="/" replace />
      ) : (
        <Navigate to="/$tenantSlug" params={{ tenantSlug: firstTenant.slug }} replace />
      );
    return documentMetadataId ? (
      <DocumentPage
        key={documentMetadataId}
        documentMetadataId={documentMetadataId}
        isVisitor
        notFound={redirect}
      />
    ) : (
      redirect
    );
  }

  return (
    <div className="relative flex h-svh overflow-hidden">
      <Sidebar
        open={sidebarOpen}
        setOpen={setSidebarOpen}
        tenants={myTenants}
        currentTenant={currentTenant}
      />
      <SidebarBackdrop open={sidebarOpen} setOpen={setSidebarOpen} />
      <SidebarOpenButton open={sidebarOpen} setOpen={setSidebarOpen} />
      <main
        className={cn(
          "h-full min-w-0 flex-1 overflow-y-auto transition-[padding] duration-200 ease-in-out motion-reduce:transition-none",
          // Leave room for the burger button beside the content on desktop, so
          // toggling the sidebar only shifts the content horizontally. On mobile
          // the content uses the full width and page headers make room instead.
          !sidebarOpen && "sm:pl-14",
        )}
      >
        {/* Wait for tenant access before child routes run tenant-scoped queries. */}
        {currentTenant === undefined ? <Loader /> : <Outlet />}
      </main>
    </div>
  );
}
