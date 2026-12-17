import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { KilpiSuperadmin } from "../kilpi/kilpi_superadmin";
import { documentTypes } from "./constants";

/**
 * Every user, tenant and user–tenant link, for the superadmin dashboard's
 * relationship graph. Returns "NOT_SUPERADMIN" instead of throwing so the
 * dashboard can show a friendly message to signed-in non-superadmins.
 */
export const usersTenantsGraph = query({
  args: {},
  returns: v.union(
    v.literal("NOT_SUPERADMIN"),
    v.object({
      /** The signed-in superadmin, who can't delete themselves. */
      currentUserId: v.id("users"),
      /** Who the signed-in superadmin is impersonating in the web app, if anyone. */
      impersonatingUserId: v.union(v.id("users"), v.null()),
      users: v.array(
        v.object({
          _id: v.id("users"),
          name: v.string(),
          email: v.string(),
          type: v.union(v.literal("user"), v.literal("superadmin")),
        }),
      ),
      tenants: v.array(
        v.object({
          _id: v.id("tenants"),
          name: v.string(),
          slug: v.string(),
          documentType: documentTypes,
        }),
      ),
      links: v.array(
        v.object({
          _id: v.id("linksUsersTenants"),
          userId: v.id("users"),
          tenantId: v.id("tenants"),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    // prettier-ignore
    const decision = await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx });
    if (!decision.granted) {
      return "NOT_SUPERADMIN" as const;
    }
    const [me, users, tenants, links] = await Promise.all([
      ctx.db.get("users", decision.subject._id),
      ctx.db.query("users").collect(),
      ctx.db.query("tenants").collect(),
      ctx.db.query("linksUsersTenants").collect(),
    ]);
    return {
      currentUserId: decision.subject._id,
      impersonatingUserId: (me?.type === "superadmin" && me.impersonateId) || null,
      users: users.map((user) => ({
        _id: user._id,
        name: user.name,
        email: user.email,
        type: user.type,
      })),
      tenants: tenants.map((tenant) => ({
        _id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        documentType: tenant.documentType,
      })),
      links: links.map((link) => ({
        _id: link._id,
        userId: link.userId,
        tenantId: link.tenantId,
      })),
    };
  },
});

/**
 * Makes the web app treat the signed-in superadmin as `userId` (see the
 * subject adapter in kilpi.ts), or stops impersonating when `userId` is null.
 * It's stored on the superadmin's user row, so it applies to all their sessions.
 */
export const setImpersonation = mutation({
  args: { userId: v.union(v.id("users"), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const decision = await KilpiSuperadmin.superadmin
      .doAnythingAsSuperadmin()
      .authorize({ ctx })
      .assert();
    if (args.userId !== null) {
      if (args.userId === decision.subject._id) {
        throw new Error("You can't impersonate yourself");
      }
      const user = await ctx.db.get("users", args.userId);
      if (!user) {
        throw new Error("User not found");
      }
    }
    await ctx.db.patch("users", decision.subject._id, { impersonateId: args.userId ?? undefined });
    return null;
  },
});

/** Links an existing user to an existing tenant; does nothing if they're already linked. */
export const createLink = mutation({
  args: { userId: v.id("users"), tenantId: v.id("tenants") },
  returns: v.id("linksUsersTenants"),
  handler: async (ctx, args) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const [user, tenant] = await Promise.all([
      ctx.db.get("users", args.userId),
      ctx.db.get("tenants", args.tenantId),
    ]);
    if (!user) {
      throw new Error("User not found");
    }
    if (!tenant) {
      throw new Error("Tenant not found");
    }
    const existing = await ctx.db
      .query("linksUsersTenants")
      .withIndex("by_userId_tenantId", (q) =>
        q.eq("userId", args.userId).eq("tenantId", args.tenantId),
      )
      .unique();
    if (existing) {
      return existing._id;
    }
    return await ctx.db.insert("linksUsersTenants", {
      userId: args.userId,
      tenantId: args.tenantId,
    });
  },
});

/** Removes one user–tenant link. */
export const deleteLink = mutation({
  args: { linkId: v.id("linksUsersTenants") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const link = await ctx.db.get("linksUsersTenants", args.linkId);
    if (!link) {
      throw new Error("Link not found");
    }
    await ctx.db.delete("linksUsersTenants", args.linkId);
    return null;
  },
});

/**
 * Deletes a user row and all of their tenant links. The Clerk account is not
 * touched, so if the person signs in again a fresh user row is created.
 */
export const deleteUser = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const decision = await KilpiSuperadmin.superadmin
      .doAnythingAsSuperadmin()
      .authorize({ ctx })
      .assert();
    if (args.userId === decision.subject._id) {
      throw new Error("You can't delete your own user");
    }
    const user = await ctx.db.get("users", args.userId);
    if (!user) {
      throw new Error("User not found");
    }
    const links = await ctx.db
      .query("linksUsersTenants")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const link of links) {
      await ctx.db.delete("linksUsersTenants", link._id);
    }
    // Stop superadmins from impersonating a user that no longer exists, which
    // would otherwise make every request of theirs fail.
    const users = await ctx.db.query("users").collect();
    for (const other of users) {
      if (other.type === "superadmin" && other.impersonateId === args.userId) {
        await ctx.db.patch("users", other._id, { impersonateId: undefined });
      }
    }
    await ctx.db.delete("users", args.userId);
    return null;
  },
});

/**
 * Deletes a tenant and its user links right away; its documents are deleted
 * in the background in batches, since a tenant can have thousands of them.
 */
export const deleteTenant = mutation({
  args: { tenantId: v.id("tenants") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await KilpiSuperadmin.superadmin.doAnythingAsSuperadmin().authorize({ ctx }).assert();
    const tenant = await ctx.db.get("tenants", args.tenantId);
    if (!tenant) {
      throw new Error("Tenant not found");
    }
    const links = await ctx.db
      .query("linksUsersTenants")
      .withIndex("by_tenantId", (q) => q.eq("tenantId", args.tenantId))
      .collect();
    for (const link of links) {
      await ctx.db.delete("linksUsersTenants", link._id);
    }
    await ctx.db.delete("tenants", args.tenantId);
    await ctx.scheduler.runAfter(0, internal.superadmin.deleteTenantDocumentsBatch, {
      tenantId: args.tenantId,
    });
    return null;
  },
});

const DOCUMENT_DELETE_BATCH_SIZE = 50;

/** Deletes a batch of a deleted tenant's documents and reschedules itself until none are left. */
export const deleteTenantDocumentsBatch = internalMutation({
  args: { tenantId: v.id("tenants") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const documents = await ctx.db
      .query("documentMetadata")
      .withIndex("by_tenantId", (q) => q.eq("tenantId", args.tenantId))
      .take(DOCUMENT_DELETE_BATCH_SIZE);
    for (const document of documents) {
      const dataRows = await ctx.db
        .query("documentData")
        .withIndex("by_documentMetadataId", (q) => q.eq("documentMetadataId", document._id))
        .collect();
      for (const row of dataRows) {
        await ctx.db.delete("documentData", row._id);
      }
      await ctx.db.delete("documentMetadata", document._id);
    }
    if (documents.length === DOCUMENT_DELETE_BATCH_SIZE) {
      await ctx.scheduler.runAfter(0, internal.superadmin.deleteTenantDocumentsBatch, args);
    }
    return null;
  },
});
