import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { Kilpi } from "../kilpi/kilpi";
import { generateUniqueSlug } from "./tenants.lib";

async function getMyTenants(ctx: QueryCtx): Promise<Doc<"tenants">[]> {
  const userIdentity = await Kilpi.$getSubject({ ctx });
  const links = await ctx.db
    .query("linksUsersTenants")
    .withIndex("by_userId", (q) => q.eq("userId", userIdentity._id))
    .collect();
  const tenantsOrNull = await Promise.all(
    links.map((link) => ctx.db.get("tenants", link.tenantId)),
  );
  return tenantsOrNull.filter((tenant) => tenant !== null);
}

export const myTenants = query({
  handler: async (ctx) => {
    return await getMyTenants(ctx);
  },
});

export const createDefaultTenant = mutation({
  handler: async (ctx) => {
    const userIdentity = await Kilpi.$getSubject({ ctx });
    const myTenants = await getMyTenants(ctx);
    if (myTenants.length > 0) {
      return;
    }
    const slug = await generateUniqueSlug(ctx);
    const tenantId = await ctx.db.insert("tenants", {
      name: "My Workspace",
      documentType: "LIST_WITH_CHECKBOXES",
      slug: slug,
    });
    await ctx.db.insert("linksUsersTenants", {
      userId: userIdentity._id,
      tenantId,
    });
  },
});

/** The tenant's regular users (no superadmins), sorted by name. */
export const listUsers = query({
  args: {
    tenantSlug: v.string(),
  },
  returns: v.array(
    v.object({
      _id: v.id("users"),
      name: v.string(),
      email: v.string(),
      phone: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    // prettier-ignore
    const decision = await Kilpi.tenant.access({ tenantSlug: args.tenantSlug }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("tenants.ts: " + (decision.message ?? "Access denied"));
    }
    const links = await ctx.db
      .query("linksUsersTenants")
      .withIndex("by_tenantId", (q) => q.eq("tenantId", decision.subject.tenantId))
      .collect();
    const usersOrNull = await Promise.all(links.map((link) => ctx.db.get("users", link.userId)));
    const people = usersOrNull
      .filter((user): user is Doc<"users"> => user !== null && user.type === "user")
      .map((user) => ({
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
      }));
    people.sort((a, b) => a.name.localeCompare(b.name, "fi"));
    return people;
  },
});
