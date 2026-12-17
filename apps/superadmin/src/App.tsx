import { SignOutButton, UserButton } from "@clerk/react";
import { api } from "@convex/_generated/api";
import { Button } from "@syncspace/ui/components/button";
import Loader from "@syncspace/ui/larger_shared_components/loader";
import { ModeToggle } from "@syncspace/ui/larger_shared_components/mode-toggle";
import { SignInScreen } from "@syncspace/ui/larger_shared_components/sign-in-screen";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import { cn } from "@syncspace/ui/lib/utils";
import { Component, type ReactNode, useSyncExternalStore } from "react";

import { DatabaseAudit } from "@/components/DatabaseAudit";
import { UsersTenantsGraph } from "@/components/UsersTenantsGraph";

/** Dashboard pages, addressed by the URL hash (e.g. #/audit) so they survive a reload. */
const PAGES = [
  { hash: "#/", label: "Users & tenants" },
  { hash: "#/audit", label: "Database audit" },
] as const;

type PageHash = (typeof PAGES)[number]["hash"];

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function useCurrentPage(): PageHash {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  return PAGES.find((page) => page.hash === hash)?.hash ?? "#/";
}

export function App() {
  return (
    <div className="min-h-svh bg-mesh">
      <AuthLoading>
        <Loader />
      </AuthLoading>
      <Unauthenticated>
        <SignInScreen />
      </Unauthenticated>
      <Authenticated>
        <Dashboard />
      </Authenticated>
    </div>
  );
}

function Dashboard() {
  const page = useCurrentPage();
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-3">
        <div className="flex items-center gap-6">
          <h1 className="text-lg font-semibold tracking-tight">Superadmin</h1>
          <nav className="flex items-center gap-1">
            {PAGES.map((item) => (
              <a
                key={item.hash}
                href={item.hash}
                aria-current={item.hash === page ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  item.hash === page && "bg-muted font-medium text-foreground",
                )}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <ModeToggle />
          <UserButton />
        </div>
      </header>
      <main className="flex-1 p-6">
        {/* Keyed by page so an error on one page doesn't stick after navigating away. */}
        <ErrorBoundary key={page}>
          {page === "#/audit" ? <DatabaseAudit /> : <GraphSection />}
        </ErrorBoundary>
      </main>
    </div>
  );
}

function GraphSection() {
  const graph = useQuery(api.superadmin.usersTenantsGraph);
  if (graph === undefined) {
    return <Loader />;
  }
  if (graph === "NOT_SUPERADMIN") {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 pt-16 text-center">
        <p className="text-muted-foreground">This account doesn't have superadmin rights.</p>
        <SignOutButton>
          <Button variant="outline">Sign out</Button>
        </SignOutButton>
      </div>
    );
  }
  return <UsersTenantsGraph {...graph} />;
}

/** Shows query errors (e.g. no user row for this Clerk account) instead of a blank page. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-xl pt-16 text-center">
          <p className="font-medium">Something went wrong</p>
          <p className="mt-2 text-sm break-words text-muted-foreground">
            {this.state.error.message}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}
