import { useNavigate } from "@tanstack/react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@syncspace/ui/components/dropdown-menu";
import { cn } from "@syncspace/ui/lib/utils";
import type { FunctionReturnType } from "convex/server";
import { ChevronDown } from "lucide-react";

import type { api } from "@convex/_generated/api";

type Tenant = FunctionReturnType<typeof api.tenants.myTenants>[number];

export function TenantDropdown({
  tenants,
  currentTenant,
}: {
  tenants: Tenant[];
  currentTenant: Tenant;
}) {
  const navigate = useNavigate();

  if (tenants.length === 1) {
    return (
      <div className="flex items-center gap-3 px-4 py-3 text-sm font-semibold text-foreground">
        <TenantLogo tenant={currentTenant} />
        <span className="min-w-0 flex-1 truncate">{currentTenant.name}</span>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="group flex w-full items-center gap-3 px-4 py-3 text-sm font-semibold text-foreground transition-colors outline-none hover:bg-accent focus-visible:bg-accent data-popup-open:bg-accent">
        <TenantLogo tenant={currentTenant} />
        <span className="min-w-0 flex-1 truncate text-left">{currentTenant.name}</span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-popup-open:rotate-180"
          aria-hidden
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent sideOffset={0}>
        {tenants.map((tenant) => (
          <DropdownMenuItem
            key={tenant._id}
            onClick={() => navigate({ to: "/$tenantSlug", params: { tenantSlug: tenant.slug } })}
            className={cn(
              "gap-3 px-4 py-3 text-sm",
              tenant._id === currentTenant._id
                ? "bg-accent/50 font-medium text-foreground"
                : "text-muted-foreground",
            )}
          >
            <TenantLogo tenant={tenant} />
            <span className="min-w-0 flex-1 truncate">{tenant.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TenantLogo({ tenant }: { tenant: Tenant }) {
  if (tenant.imageUrl) {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted">
        <img src={tenant.imageUrl} alt="" className="max-h-full max-w-full object-contain" />
      </span>
    );
  }
  return (
    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm bg-muted text-[10px] font-semibold text-muted-foreground uppercase">
      {tenant.name.charAt(0)}
    </span>
  );
}
