import { HeadContent, Navigate, Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { Toaster } from "@syncspace/ui/components/sonner";
import { useConvexAuth, useQuery, useMutation } from "convex/react";
import { api } from "@convex/_generated/api";

import { ThemeProvider } from "@syncspace/ui/larger_shared_components/theme-provider";

import "../index.css";

export interface RouterAppContext {}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  // Unknown paths go to the root, which shows sign-in or forwards to the dashboard.
  notFoundComponent: () => <Navigate to="/" replace />,
  head: () => ({
    meta: [
      {
        title: "syncspace",
      },
      {
        name: "description",
        content: "syncspace is a web application",
      },
    ],
    links: [
      {
        rel: "icon",
        href: "/favicon.ico",
      },
    ],
  }),
});

function RootComponent() {
  const { isAuthenticated } = useConvexAuth();
  const myUser = useQuery(api.users.myUser, isAuthenticated ? {} : "skip");
  const createMyUser = useMutation(api.users.createMyUser);
  const createDefaultTenant = useMutation(api.tenants.createDefaultTenant);
  if (myUser === "USER_NOT_FOUND") {
    void createMyUser();
  }
  const myTenants = useQuery(
    api.tenants.myTenants,
    isAuthenticated || myUser === "USER_NOT_FOUND" ? {} : "skip",
  );
  if (myTenants && myTenants.length === 0) {
    void createDefaultTenant();
  }
  return (
    <>
      <HeadContent />
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        enableSystem={false}
        themes={["light", "dark"]}
        disableTransitionOnChange
        storageKey="vite-ui-theme"
      >
        <div className="min-h-svh bg-mesh">
          <Outlet />
        </div>
        <Toaster richColors />
      </ThemeProvider>
      <TanStackRouterDevtools position="bottom-right" />
    </>
  );
}
