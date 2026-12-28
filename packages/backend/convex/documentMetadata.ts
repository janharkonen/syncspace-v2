import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Kilpi } from "../kilpi/kilpi";
import schema from "./schema";

export const list = query({
  args: {
    tenantSlug: v.string(),
  },
  handler: async (ctx, args) => {
    // prettier-ignore
    const decision = await Kilpi.tenant.access({ tenantSlug: args.tenantSlug }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    const documentMetadata = await ctx.db
      .query("documentMetadata")
      .withIndex("by_tenantId", (q) => q.eq("tenantId", decision.subject.tenantId))
      .order("desc")
      .collect();
    return documentMetadata.map((metadata) => ({
      _id: metadata._id,
      name: metadata.name,
      created_by: metadata.created_by,
    }));
  },
});

export const create = mutation({
  args: {
    tenantSlug: v.string(),
    name: v.string(),
  },
  returns: v.id("documentMetadata"),
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) {
      throw new Error("documents.ts: Document name is required");
    }
    // prettier-ignore
    const decision = await Kilpi.tenant.access({ tenantSlug: args.tenantSlug }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    return await ctx.db.insert("documentMetadata", {
      tenantId: decision.subject.tenantId,
      name,
      created_by: decision.subject._id,
      public: false,
      checked: "boolean",
    });
  },
});

export const rename = mutation({
  args: {
    documentMetadataId: v.id("documentMetadata"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) {
      throw new Error("documents.ts: Document name is required");
    }
    // prettier-ignore
    const decision = await Kilpi.document.access({ documentMetadataId: args.documentMetadataId }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    await ctx.db.patch("documentMetadata", args.documentMetadataId, { name });
  },
});

export const remove = mutation({
  args: {
    documentMetadataId: v.id("documentMetadata"),
  },
  handler: async (ctx, args) => {
    // prettier-ignore
    const decision = await Kilpi.document.access({ documentMetadataId: args.documentMetadataId }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    const items = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) =>
        q.eq("documentMetadataId", args.documentMetadataId),
      )
      .collect();
    for (const item of items) {
      await ctx.db.delete("documentData", item._id);
    }
    await ctx.db.delete("documentMetadata", args.documentMetadataId);
  },
});

export const duplicate = mutation({
  args: {
    documentMetadataId: v.id("documentMetadata"),
  },
  returns: v.id("documentMetadata"),
  handler: async (ctx, args) => {
    // prettier-ignore
    const decision = await Kilpi.document.access({ documentMetadataId: args.documentMetadataId }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    const { documentMetadata } = decision.subject;
    const documentMetadataId = await ctx.db.insert("documentMetadata", {
      tenantId: documentMetadata.tenantId,
      name: `${documentMetadata.name} (kopio)`,
      created_by: decision.subject._id,
      // The copy isn't shared, even if the original is
      public: false,
      checked: documentMetadata.checked,
    });
    const items = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) => q.eq("documentMetadataId", documentMetadata._id))
      .collect();
    for (const { checked, text, order } of items) {
      await ctx.db.insert("documentData", { documentMetadataId, checked, text, order });
    }
    return documentMetadataId;
  },
});

/** Changes who can open the document and what its checkboxes go through when clicked. */
export const updateSettings = mutation({
  args: {
    documentMetadataId: v.id("documentMetadata"),
    public: v.optional(v.boolean()),
    checked: v.optional(schema.tables.documentMetadata.validator.fields.checked),
  },
  returns: v.null(),
  handler: async (ctx, { documentMetadataId, ...patch }) => {
    const decision = await Kilpi.document.access({ documentMetadataId }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    if (Array.isArray(patch.checked)) {
      const names = new Set(patch.checked.map((name) => name.trim()).filter(Boolean));
      patch.checked = names.size > 0 ? [...names] : "boolean";
    }
    await ctx.db.patch("documentMetadata", documentMetadataId, patch);
    return null;
  },
});
