import { UserButton } from "@clerk/react";
import { Button } from "@syncspace/ui/components/button";
import syncspaceLogo from "@syncspace/ui/assets/syncspace_logo.png";
import { cn } from "@syncspace/ui/lib/utils";
import type { FunctionReturnType } from "convex/server";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import type { api } from "@convex/_generated/api";

import { DocumentList } from "./-document-list";
import { ModeToggle } from "@syncspace/ui/larger_shared_components/mode-toggle";
import { TenantDropdown } from "./-tenant-dropdown";

type Tenant = FunctionReturnType<typeof api.tenants.myTenants>[number];

/** Matches Tailwind `sm` (640px): below this the sidebar is an overlay. */
const MOBILE_SIDEBAR_QUERY = "(max-width: 639px)";

export function isMobileSidebarViewport() {
  return window.matchMedia(MOBILE_SIDEBAR_QUERY).matches;
}

export const SIDEBAR_ID = "primary-sidebar";

export function Sidebar({
  open,
  setOpen,
  tenants,
  currentTenant,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  tenants: Tenant[] | undefined;
  currentTenant: Tenant | undefined;
}) {
  return (
    <aside
      id={SIDEBAR_ID}
      aria-label="Sidebar"
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "glass absolute inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] shrink-0 flex-col overflow-hidden border-r border-border/40 shadow-xl transition-[translate,margin] duration-200 ease-in-out motion-reduce:transition-none sm:static sm:w-64 sm:shadow-none",
        open ? "translate-x-0" : "-translate-x-full sm:-ml-64 sm:translate-x-0",
      )}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border/40 px-3 py-3">
        <img src={syncspaceLogo} alt="" className="size-8 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight">
          Syncspace
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Close sidebar"
          aria-controls={SIDEBAR_ID}
          aria-expanded={open}
          onClick={() => setOpen(false)}
          className="shrink-0 text-muted-foreground"
        >
          <PanelLeftClose className="size-5" aria-hidden />
        </Button>
      </div>

      {tenants !== undefined && currentTenant !== undefined ? (
        <>
          <div className="shrink-0 border-b border-border/40">
            <TenantDropdown tenants={tenants} currentTenant={currentTenant} />
          </div>
          {/* Keyed so the search and dialog state reset when switching tenants. */}
          <DocumentList
            key={currentTenant._id}
            tenantSlug={currentTenant.slug}
            onDocumentSelect={() => {
              if (isMobileSidebarViewport()) {
                setOpen(false);
              }
            }}
          />
        </>
      ) : (
        <div className="min-h-0 flex-1" />
      )}

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border/40 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex min-w-0 flex-1 items-center [&_.cl-userButtonTrigger]:max-w-full">
          <UserButton
            showName
            appearance={{
              elements: {
                // Clerk renders the name before the avatar; show the avatar first.
                userButtonBox: { flexDirection: "row-reverse" },
                userButtonOuterIdentifier: {
                  paddingInlineStart: 0,
                  paddingInlineEnd: "0.5rem",
                },
              },
            }}
          />
        </div>
        <ModeToggle />
      </div>
    </aside>
  );
}

export function SidebarOpenButton({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-lg"
      aria-label="Open sidebar"
      aria-controls={SIDEBAR_ID}
      aria-expanded={open}
      onClick={() => setOpen(true)}
      className={cn(
        "glass absolute top-3 left-3 z-30 transition-opacity duration-200 ease-in-out motion-reduce:transition-none",
        open ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <PanelLeftOpen className="size-5" aria-hidden />
    </Button>
  );
}

export function SidebarBackdrop({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  return (
    <div
      aria-hidden
      onClick={() => setOpen(false)}
      className={cn(
        "absolute inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-200 ease-in-out motion-reduce:transition-none sm:hidden",
        open ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    />
  );
}
