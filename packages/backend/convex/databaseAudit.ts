import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { KilpiSuperadmin } from "../kilpi/kilpi_superadmin";

/*
 * Consistency checks for the superadmin dashboard's "Database audit" page.
 * Each check is its own query, so the dashboard shows its result live: Convex
 * re-runs it whenever a row it read changes.
 *
 * Every check returns { pass: "true" } or { pass: "false", explanation } where
 * the explanation is in Finnish. Failing checks also list the offending rows
 * in `issues` so the dashboard can render them as a table.
 */

/** Each documentData row's documentMetadataId must point to a row that exists. */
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
    const metadataIds = new Set(metadataRows.map((metadata) => metadata._id));
    const issues = dataRows
      .filter((row) => !metadataIds.has(row.documentMetadataId))
      .map((row) => ({ documentDataId: row._id, documentMetadataId: row.documentMetadataId }));

    if (issues.length === 0) {
      return { pass: "true" as const, checked: dataRows.length };
    }
    const lines = issues.map(
      (issue) =>
        `documentData ${issue.documentDataId}: documentMetadata ${issue.documentMetadataId} not found.`,
    );
    return {
      pass: "false" as const,
      checked: dataRows.length,
      explanation:
        `${issues.length}/${dataRows.length} data rows point to a metadata row that doesn't exist:\n` +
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
