import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { KilpiSuperadmin } from "../kilpi/kilpi_superadmin";
import { documentTypes } from "./constants";

/*
 * Consistency checks for the superadmin dashboard's "Database audit" page.
 * Each check is its own query, so the dashboard shows its result live: Convex
 * re-runs it whenever a row it read changes.
 *
 * Every check returns { pass: "true" } or { pass: "false", explanation } where
 * the explanation is in Finnish. Failing checks also list the offending rows
 * in `issues` so the dashboard can render them as a table.
 */

/** Every documentData row, grouped by the documentMetadata row it belongs to. */
function groupDataByMetadataId(dataRows: Doc<"documentData">[]) {
  const byMetadataId = new Map<Id<"documentMetadata">, Doc<"documentData">[]>();
  for (const row of dataRows) {
    const rows = byMetadataId.get(row.documentMetadataId);
    if (rows) {
      rows.push(row);
    } else {
      byMetadataId.set(row.documentMetadataId, [row]);
    }
  }
  return byMetadataId;
}

function documentRows(count: number) {
  return `${count} documentData ${count === 1 ? "row" : "rows"}`;
}

const documentIssueFields = {
  documentMetadataId: v.id("documentMetadata"),
  name: v.string(),
  tenantName: v.union(v.string(), v.null()),
};

/** Each documentMetadata row must have exactly one documentData row. */
export const oneDataRowPerMetadata = query({
  args: {},
  returns: v.union(
    v.object({ pass: v.literal("true"), checked: v.number() }),
    v.object({
      pass: v.literal("false"),
      checked: v.number(),
      explanation: v.string(),
      issues: v.array(v.object({ ...documentIssueFields, dataRowCount: v.number() })),
    }),
  ),
  handler: async (ctx) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const [metadataRows, dataRows, tenants] = await Promise.all([
      ctx.db.query("documentMetadata").collect(),
      ctx.db.query("documentData").collect(),
      ctx.db.query("tenants").collect(),
    ]);
    const dataByMetadataId = groupDataByMetadataId(dataRows);
    const tenantNames = new Map(tenants.map((tenant) => [tenant._id, tenant.name]));

    const issues = metadataRows
      .map((metadata) => ({
        documentMetadataId: metadata._id,
        name: metadata.name,
        tenantName: tenantNames.get(metadata.tenantId) ?? null,
        dataRowCount: dataByMetadataId.get(metadata._id)?.length ?? 0,
      }))
      .filter((issue) => issue.dataRowCount !== 1);

    if (issues.length === 0) {
      return { pass: "true" as const, checked: metadataRows.length };
    }
    const lines = issues.map(
      (issue) =>
        `documentMetadata ${issue.documentMetadataId} (${issue.name}): ` +
        `${documentRows(issue.dataRowCount)}, should be exactly 1.`,
    );
    return {
      pass: "false" as const,
      checked: metadataRows.length,
      explanation:
        `${issues.length}/${metadataRows.length} documentMetadata rows do not have exactly one ` +
        `documentData row:\n` +
        lines.join("\n"),
      issues,
    };
  },
});

/**
 * The reverse of oneDataRowPerMetadata: each documentData row must have exactly
 * one documentMetadata row. documentData.documentMetadataId holds a single id
 * and ids are unique, so the count is 0 or 1; 0 means the id dangles.
 */
export const oneMetadataRowPerData = query({
  args: {},
  returns: v.union(
    v.object({ pass: v.literal("true"), checked: v.number() }),
    v.object({
      pass: v.literal("false"),
      checked: v.number(),
      explanation: v.string(),
      issues: v.array(
        v.object({
          documentDataId: v.id("documentData"),
          documentMetadataId: v.id("documentMetadata"),
          documentType: documentTypes,
          metadataRowCount: v.number(),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const [metadataRows, dataRows] = await Promise.all([
      ctx.db.query("documentMetadata").collect(),
      ctx.db.query("documentData").collect(),
    ]);
    const metadataCountById = new Map<Id<"documentMetadata">, number>();
    for (const metadata of metadataRows) {
      metadataCountById.set(metadata._id, (metadataCountById.get(metadata._id) ?? 0) + 1);
    }

    const issues = dataRows
      .map((row) => ({
        documentDataId: row._id,
        documentMetadataId: row.documentMetadataId,
        documentType: row.documentType,
        metadataRowCount: metadataCountById.get(row.documentMetadataId) ?? 0,
      }))
      .filter((issue) => issue.metadataRowCount !== 1);

    if (issues.length === 0) {
      return { pass: "true" as const, checked: dataRows.length };
    }
    const lines = issues.map(
      (issue) =>
        `documentData ${issue.documentDataId} (${issue.documentType}): ` +
        `${issue.metadataRowCount} documentMetadata ${issue.metadataRowCount === 1 ? "row" : "rows"} ` +
        `with id ${issue.documentMetadataId}, should be exactly 1.`,
    );
    return {
      pass: "false" as const,
      checked: dataRows.length,
      explanation:
        `${issues.length}/${dataRows.length} documentData rows do not have exactly one ` +
        `documentMetadata row:\n` +
        lines.join("\n"),
      issues,
    };
  },
});

/**
 * Each documentMetadata row's documentData.documentType must match the
 * documentType of the tenant the documentMetadata row belongs to. Rows with no
 * documentData are skipped here; oneDataRowPerMetadata reports those.
 */
export const documentTypeMatchesTenant = query({
  args: {},
  returns: v.union(
    v.object({ pass: v.literal("true"), checked: v.number() }),
    v.object({
      pass: v.literal("false"),
      checked: v.number(),
      explanation: v.string(),
      issues: v.array(
        v.object({
          ...documentIssueFields,
          /** null when the tenant row doesn't exist. */
          tenantDocumentType: v.union(documentTypes, v.null()),
          dataDocumentTypes: v.array(documentTypes),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const [metadataRows, dataRows, tenants] = await Promise.all([
      ctx.db.query("documentMetadata").collect(),
      ctx.db.query("documentData").collect(),
      ctx.db.query("tenants").collect(),
    ]);
    const dataByMetadataId = groupDataByMetadataId(dataRows);
    const tenantsById = new Map(tenants.map((tenant) => [tenant._id, tenant]));

    let checked = 0;
    const issues = [];
    const lines: string[] = [];
    for (const metadata of metadataRows) {
      const rows = dataByMetadataId.get(metadata._id);
      if (!rows) {
        continue;
      }
      checked++;
      const tenant = tenantsById.get(metadata.tenantId);
      const dataDocumentTypes = rows.map((row) => row.documentType);
      if (tenant && dataDocumentTypes.every((type) => type === tenant.documentType)) {
        continue;
      }
      issues.push({
        documentMetadataId: metadata._id,
        name: metadata.name,
        tenantName: tenant?.name ?? null,
        tenantDocumentType: tenant?.documentType ?? null,
        dataDocumentTypes,
      });
      const prefix = `documentMetadata ${metadata._id} (${metadata.name}): `;
      lines.push(
        tenant
          ? prefix +
              `documentData row's documentType is ${dataDocumentTypes.join(", ")}, but ` +
              `tenant "${tenant.name}" has documentType ${tenant.documentType}.`
          : prefix + `tenant ${metadata.tenantId} not found, so documentType can't be compared.`,
      );
    }

    if (issues.length === 0) {
      return { pass: "true" as const, checked };
    }
    return {
      pass: "false" as const,
      checked,
      explanation:
        `${issues.length}/${checked} documents have a documentData documentType that doesn't match ` +
        `the tenant's documentType:\n` +
        lines.join("\n"),
      issues,
    };
  },
});

/**
 * Each tenant's slug must be unique: the web app picks the current tenant by
 * its slug in the URL, so two tenants sharing one would make one of them
 * unreachable. Slugs are compared exactly, as the URL lookup does.
 */
export const uniqueTenantSlugs = query({
  args: {},
  returns: v.union(
    v.object({ pass: v.literal("true"), checked: v.number() }),
    v.object({
      pass: v.literal("false"),
      checked: v.number(),
      explanation: v.string(),
      issues: v.array(
        v.object({
          slug: v.string(),
          tenants: v.array(v.object({ tenantId: v.id("tenants"), name: v.string() })),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const tenants = await ctx.db.query("tenants").collect();
    const tenantsBySlug = new Map<string, Doc<"tenants">[]>();
    for (const tenant of tenants) {
      tenantsBySlug.set(tenant.slug, [...(tenantsBySlug.get(tenant.slug) ?? []), tenant]);
    }

    const issues = [...tenantsBySlug]
      .filter(([, sharing]) => sharing.length > 1)
      .map(([slug, sharing]) => ({
        slug,
        tenants: sharing.map((tenant) => ({ tenantId: tenant._id, name: tenant.name })),
      }));

    if (issues.length === 0) {
      return { pass: "true" as const, checked: tenants.length };
    }
    const lines = issues.map(
      (issue) =>
        `slug "${issue.slug}": ${issue.tenants.length} tenants (` +
        issue.tenants.map((tenant) => `${tenant.name} ${tenant.tenantId}`).join(", ") +
        `), should be exactly 1.`,
    );
    return {
      pass: "false" as const,
      checked: tenants.length,
      explanation: `${issues.length} slugs are used by more than one tenant:\n` + lines.join("\n"),
      issues,
    };
  },
});

/**
 * Each linksUsersTenants row's userId and tenantId must point to rows that
 * exist. Issues carry the name of whichever side does exist (null when it's
 * the dangling one).
 */
export const linksUsersTenantsReferencesExist = query({
  args: {},
  returns: v.union(
    v.object({ pass: v.literal("true"), checked: v.number() }),
    v.object({
      pass: v.literal("false"),
      checked: v.number(),
      explanation: v.string(),
      issues: v.array(
        v.object({
          linkId: v.id("linksUsersTenants"),
          userId: v.id("users"),
          /** null when the user row doesn't exist. */
          userName: v.union(v.string(), v.null()),
          tenantId: v.id("tenants"),
          /** null when the tenant row doesn't exist. */
          tenantName: v.union(v.string(), v.null()),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const [links, users, tenants] = await Promise.all([
      ctx.db.query("linksUsersTenants").collect(),
      ctx.db.query("users").collect(),
      ctx.db.query("tenants").collect(),
    ]);
    const userNames = new Map(users.map((user) => [user._id, user.name]));
    const tenantNames = new Map(tenants.map((tenant) => [tenant._id, tenant.name]));

    const issues = links
      .map((link) => ({
        linkId: link._id,
        userId: link.userId,
        userName: userNames.get(link.userId) ?? null,
        tenantId: link.tenantId,
        tenantName: tenantNames.get(link.tenantId) ?? null,
      }))
      .filter((issue) => issue.userName === null || issue.tenantName === null);

    if (issues.length === 0) {
      return { pass: "true" as const, checked: links.length };
    }
    const lines = issues.map((issue) => {
      const missing = [
        issue.userName === null && `user ${issue.userId} not found`,
        issue.tenantName === null && `tenant ${issue.tenantId} not found`,
      ].filter(Boolean);
      return `linksUsersTenants ${issue.linkId}: ${missing.join(", ")}.`;
    });
    return {
      pass: "false" as const,
      checked: links.length,
      explanation:
        `${issues.length}/${links.length} linksUsersTenants rows point to a user or tenant ` +
        `that doesn't exist:\n` +
        lines.join("\n"),
      issues,
    };
  },
});
