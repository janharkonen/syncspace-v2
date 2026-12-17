import { api } from "@convex/_generated/api";
import { Skeleton } from "@syncspace/ui/components/skeleton";
import { getRouteApi } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { StatusChip, type SaveStatus } from "./-StatusChip";

const route = getRouteApi("/_authenticated/$tenantSlug/$documentMetadataId/");

function OfferHeaderTextSkeleton() {
  return (
    <div aria-hidden className="min-w-0">
      <div className="text-sm font-semibold">
        <Skeleton className="h-[1lh] w-40 max-w-full" />
      </div>
      <div className="text-xs">
        <Skeleton className="h-[1lh] w-28 max-w-full" />
      </div>
    </div>
  );
}

export function Header({ status, actions }: { status: SaveStatus; actions?: React.ReactNode }) {
  const { documentMetadataId } = route.useParams();
  const headerData = useQuery(api.documentMetadata.get, { documentMetadataId });

  return (
    <div className="sticky top-0 z-10 border-b border-border/40 bg-background/95 backdrop-blur-sm">
      <div
        aria-busy={headerData === undefined}
        // On mobile the sidebar open button floats over the header's left edge.
        className="flex items-center justify-between gap-4 py-3 pr-4 pl-16 sm:pl-4"
      >
        {headerData ? (
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold">{headerData.name}</h1>
            <p className="text-xs text-muted-foreground">{headerData.totalNumberOfItems} kohtaa</p>
          </div>
        ) : (
          <OfferHeaderTextSkeleton />
        )}
        <div className="flex shrink-0 items-center gap-2">
          <StatusChip status={status} />
          {actions}
        </div>
      </div>
    </div>
  );
}
