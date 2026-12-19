import { api } from "@convex/_generated/api";
import { Button } from "@syncspace/ui/components/button";
import { Skeleton } from "@syncspace/ui/components/skeleton";
import { cn } from "@syncspace/ui/lib/utils";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CircleCheck, CircleX, Copy } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";

type OneDataRowResult = FunctionReturnType<typeof api.databaseAudit.oneDataRowPerMetadata>;
type OneMetadataRowResult = FunctionReturnType<typeof api.databaseAudit.oneMetadataRowPerData>;
type TypeMatchResult = FunctionReturnType<typeof api.databaseAudit.documentTypeMatchesTenant>;
type UniqueSlugResult = FunctionReturnType<typeof api.databaseAudit.uniqueTenantSlugs>;
type LinkReferencesResult = FunctionReturnType<
  typeof api.databaseAudit.linksUsersTenantsReferencesExist
>;

/** Failing rows shown before the "Show all" button. */
const ISSUE_PREVIEW_LIMIT = 25;

/**
 * Consistency checks over the document and tenant tables. Each check is a live Convex
 * query, so a card turns red the moment a write breaks its rule and green
 * again once it's fixed, without reloading.
 */
export function DatabaseAudit() {
  const oneDataRow = useQuery(api.databaseAudit.oneDataRowPerMetadata);
  const oneMetadataRow = useQuery(api.databaseAudit.oneMetadataRowPerData);
  const typeMatch = useQuery(api.databaseAudit.documentTypeMatchesTenant);
  const uniqueSlugs = useQuery(api.databaseAudit.uniqueTenantSlugs);
  const linkReferences = useQuery(api.databaseAudit.linksUsersTenantsReferencesExist);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Database audit</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Consistency checks that re-run by themselves whenever the rows they read change.
          </p>
        </div>
        <LiveIndicator />
      </div>

      <Summary results={[oneDataRow, oneMetadataRow, typeMatch, uniqueSlugs, linkReferences]} />

      <AuditCheck
        title="One documentData row per document"
        rule="Every documentMetadata row has exactly one documentData row pointing to it."
        result={oneDataRow}
        unit="documents"
        renderIssues={(result) => <DataRowCountTable issues={result.issues} />}
      />
      <AuditCheck
        title="One documentMetadata row per documentData row"
        rule="Every documentData row has exactly one documentMetadata row: its documentMetadataId points to a row that exists."
        result={oneMetadataRow}
        unit="documentData rows"
        renderIssues={(result) => <MetadataRowCountTable issues={result.issues} />}
      />
      <AuditCheck
        title="documentType matches the tenant"
        rule="For every documentMetadata row, the documentType of its documentData row equals the documentType of its tenant. Documents without a documentData row are skipped here; the check above reports them."
        result={typeMatch}
        unit="documents with data"
        renderIssues={(result) => <TypeMismatchTable issues={result.issues} />}
      />
      <AuditCheck
        title="Unique tenant slugs"
        rule="No two tenants share a slug. The web app finds the current tenant by the slug in the URL, so a shared slug makes all but one of those tenants unreachable."
        result={uniqueSlugs}
        unit="tenants"
        renderIssues={(result) => <DuplicateSlugTable issues={result.issues} />}
      />
      <AuditCheck
        title="User–tenant links point to existing rows"
        rule="Every linksUsersTenants row's userId points to a users row that exists, and its tenantId points to a tenants row that exists."
        result={linkReferences}
        unit="links"
        renderIssues={(result) => <DanglingLinkTable issues={result.issues} />}
      />
    </div>
  );
}

function LiveIndicator() {
  return (
    <span className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500 opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-green-500" />
      </span>
      Live
    </span>
  );
}

function Summary({ results }: { results: ({ pass: "true" | "false" } | undefined)[] }) {
  if (results.some((result) => result === undefined)) {
    return <Skeleton className="h-16 rounded-xl" />;
  }
  const failing = results.filter((result) => result?.pass === "false").length;
  const ok = failing === 0;
  return (
    <div
      className={cn(
        "flex items-center gap-4 rounded-xl border px-5 py-4 transition-colors",
        ok ? "border-green-500/30 bg-green-500/10" : "border-destructive/40 bg-destructive/10",
      )}
    >
      {ok ? (
        <CircleCheck className="size-7 shrink-0 text-green-600 dark:text-green-400" />
      ) : (
        <CircleX className="size-7 shrink-0 text-destructive" />
      )}
      <div>
        <p className="font-medium">
          {ok ? "The database is consistent" : `${failing} of ${results.length} checks failing`}
        </p>
        <p className="text-sm text-muted-foreground">
          {ok
            ? `All ${results.length} checks pass.`
            : "The rows breaking each rule are listed below and disappear as soon as they're fixed."}
        </p>
      </div>
    </div>
  );
}

type AnyResult =
  | OneDataRowResult
  | OneMetadataRowResult
  | TypeMatchResult
  | UniqueSlugResult
  | LinkReferencesResult;

function AuditCheck<R extends AnyResult>({
  title,
  rule,
  result,
  unit,
  renderIssues,
}: {
  title: string;
  rule: string;
  result: R | undefined;
  unit: string;
  renderIssues: (result: Extract<R, { pass: "false" }>) => ReactNode;
}) {
  const updatedAt = useUpdatedAt(result);
  const failed = result?.pass === "false";

  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl bg-card ring-1 transition-shadow",
        failed ? "ring-destructive/50" : "ring-foreground/10",
      )}
    >
      <header className="flex flex-wrap items-start gap-4 px-5 py-4">
        <StatusIcon result={result} />
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{rule}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge result={result} />
          {result && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {result.checked.toLocaleString("fi-FI")} {unit} checked
              {updatedAt && ` · ${updatedAt}`}
            </span>
          )}
        </div>
      </header>
      {result?.pass === "false" && (
        <div className="border-t border-border">
          <Explanation text={result.explanation} />
          {renderIssues(result as Extract<R, { pass: "false" }>)}
        </div>
      )}
    </section>
  );
}

/** Time of the latest result from the server, so it's visible that the check re-ran. */
function useUpdatedAt(result: unknown) {
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  useEffect(() => {
    if (result !== undefined) {
      setUpdatedAt(new Date().toLocaleTimeString("fi-FI"));
    }
  }, [result]);
  return updatedAt;
}

function StatusIcon({ result }: { result: AnyResult | undefined }) {
  if (result === undefined) {
    return <Skeleton className="size-6 rounded-full" />;
  }
  return result.pass === "true" ? (
    <CircleCheck className="size-6 shrink-0 text-green-600 dark:text-green-400" />
  ) : (
    <CircleX className="size-6 shrink-0 text-destructive" />
  );
}

function StatusBadge({ result }: { result: AnyResult | undefined }) {
  if (result === undefined) {
    return <Skeleton className="h-5 w-14 rounded-full" />;
  }
  const pass = result.pass === "true";
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide uppercase",
        pass
          ? "bg-green-500/15 text-green-700 dark:text-green-300"
          : "bg-destructive/15 text-destructive",
      )}
    >
      {pass ? "Pass" : `Fail · ${result.issues.length}`}
    </span>
  );
}

/** The Finnish explanation from the query: its first line, plus a copy button for all of it. */
function Explanation({ text }: { text: string }) {
  const [summary] = text.split("\n");
  return (
    <div className="flex items-center gap-3 bg-destructive/5 px-5 py-3">
      <p className="min-w-0 flex-1 text-sm" lang="fi">
        {summary}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          navigator.clipboard.writeText(text).then(
            () => toast.success("Explanation copied"),
            () => toast.error("Couldn't copy to the clipboard"),
          );
        }}
      >
        <Copy />
        Copy explanation
      </Button>
    </div>
  );
}

function IssueTable<T>({
  issues,
  columns,
}: {
  issues: T[];
  columns: { header: string; className?: string; cell: (issue: T) => ReactNode }[];
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? issues : issues.slice(0, ISSUE_PREVIEW_LIMIT);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            {columns.map((column) => (
              <th key={column.header} className={cn("px-5 py-2 font-medium", column.className)}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((issue, index) => (
            <tr key={index} className="border-b border-border last:border-b-0 hover:bg-muted/40">
              {columns.map((column) => (
                <td key={column.header} className={cn("px-5 py-2.5 align-top", column.className)}>
                  {column.cell(issue)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {issues.length > ISSUE_PREVIEW_LIMIT && (
        <div className="border-t border-border px-5 py-2 text-center">
          <Button variant="ghost" size="sm" onClick={() => setShowAll((value) => !value)}>
            {showAll ? "Show fewer" : `Show all ${issues.length.toLocaleString("fi-FI")}`}
          </Button>
        </div>
      )}
    </div>
  );
}

function DocumentCell({ name, id }: { name: string; id: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{name || "(no name)"}</p>
      <p className="font-mono text-xs text-muted-foreground select-all">{id}</p>
    </div>
  );
}

function TenantCell({ name }: { name: string | null }) {
  return name ?? <span className="text-destructive">Tenant missing</span>;
}

function TypeChip({ type, wrong }: { type: string; wrong?: boolean }) {
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 font-mono text-xs",
        wrong ? "bg-destructive/15 text-destructive" : "bg-muted text-foreground",
      )}
    >
      {type}
    </span>
  );
}

type DataRowIssue = Extract<OneDataRowResult, { pass: "false" }>["issues"][number];

function DataRowCountTable({ issues }: { issues: DataRowIssue[] }) {
  return (
    <IssueTable
      issues={issues}
      columns={[
        {
          header: "Document",
          cell: (issue) => <DocumentCell name={issue.name} id={issue.documentMetadataId} />,
        },
        { header: "Tenant", cell: (issue) => <TenantCell name={issue.tenantName} /> },
        {
          header: "documentData rows",
          className: "text-right",
          cell: (issue) => (
            <span className="inline-flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {issue.dataRowCount === 0 ? "missing" : "duplicates"}
              </span>
              <span className="min-w-8 rounded-md bg-destructive/15 px-2 py-0.5 text-center font-mono font-semibold text-destructive tabular-nums">
                {issue.dataRowCount}
              </span>
            </span>
          ),
        },
      ]}
    />
  );
}

type MetadataRowIssue = Extract<OneMetadataRowResult, { pass: "false" }>["issues"][number];

function MetadataRowCountTable({ issues }: { issues: MetadataRowIssue[] }) {
  return (
    <IssueTable
      issues={issues}
      columns={[
        {
          header: "documentData row",
          cell: (issue) => (
            <div className="flex flex-col items-start gap-1">
              <TypeChip type={issue.documentType} />
              <span className="font-mono text-xs text-muted-foreground select-all">
                {issue.documentDataId}
              </span>
            </div>
          ),
        },
        {
          header: "documentMetadataId",
          cell: (issue) => (
            <span className="font-mono text-xs select-all">{issue.documentMetadataId}</span>
          ),
        },
        {
          header: "documentMetadata rows",
          className: "text-right",
          cell: (issue) => (
            <span className="inline-flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {issue.metadataRowCount === 0 ? "missing" : "duplicates"}
              </span>
              <span className="min-w-8 rounded-md bg-destructive/15 px-2 py-0.5 text-center font-mono font-semibold text-destructive tabular-nums">
                {issue.metadataRowCount}
              </span>
            </span>
          ),
        },
      ]}
    />
  );
}

type TypeIssue = Extract<TypeMatchResult, { pass: "false" }>["issues"][number];

function TypeMismatchTable({ issues }: { issues: TypeIssue[] }) {
  return (
    <IssueTable
      issues={issues}
      columns={[
        {
          header: "Document",
          cell: (issue) => <DocumentCell name={issue.name} id={issue.documentMetadataId} />,
        },
        { header: "Tenant", cell: (issue) => <TenantCell name={issue.tenantName} /> },
        {
          header: "Tenant type",
          cell: (issue) =>
            issue.tenantDocumentType ? (
              <TypeChip type={issue.tenantDocumentType} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          header: "documentData type",
          cell: (issue) => (
            <span className="flex flex-wrap gap-1">
              {issue.dataDocumentTypes.map((type, index) => (
                <TypeChip key={index} type={type} wrong={type !== issue.tenantDocumentType} />
              ))}
            </span>
          ),
        },
      ]}
    />
  );
}

type SlugIssue = Extract<UniqueSlugResult, { pass: "false" }>["issues"][number];

function DuplicateSlugTable({ issues }: { issues: SlugIssue[] }) {
  return (
    <IssueTable
      issues={issues}
      columns={[
        {
          header: "Slug",
          cell: (issue) => <span className="font-mono text-xs select-all">{issue.slug}</span>,
        },
        {
          header: "Tenants",
          cell: (issue) => (
            <div className="flex flex-col gap-2">
              {issue.tenants.map((tenant) => (
                <DocumentCell key={tenant.tenantId} name={tenant.name} id={tenant.tenantId} />
              ))}
            </div>
          ),
        },
        {
          header: "Tenants with slug",
          className: "text-right",
          cell: (issue) => (
            <span className="min-w-8 rounded-md bg-destructive/15 px-2 py-0.5 text-center font-mono font-semibold text-destructive tabular-nums">
              {issue.tenants.length}
            </span>
          ),
        },
      ]}
    />
  );
}

type LinkIssue = Extract<LinkReferencesResult, { pass: "false" }>["issues"][number];

function ReferenceCell({
  name,
  id,
  missing,
}: {
  name: string | null;
  id: string;
  missing: string;
}) {
  return (
    <div className="min-w-0">
      {name === null ? (
        <p className="font-medium text-destructive">{missing}</p>
      ) : (
        <p className="truncate font-medium">{name || "(no name)"}</p>
      )}
      <p className="font-mono text-xs text-muted-foreground select-all">{id}</p>
    </div>
  );
}

function DanglingLinkTable({ issues }: { issues: LinkIssue[] }) {
  return (
    <IssueTable
      issues={issues}
      columns={[
        {
          header: "linksUsersTenants row",
          cell: (issue) => <span className="font-mono text-xs select-all">{issue.linkId}</span>,
        },
        {
          header: "User",
          cell: (issue) => (
            <ReferenceCell name={issue.userName} id={issue.userId} missing="User missing" />
          ),
        },
        {
          header: "Tenant",
          cell: (issue) => (
            <ReferenceCell name={issue.tenantName} id={issue.tenantId} missing="Tenant missing" />
          ),
        },
      ]}
    />
  );
}
