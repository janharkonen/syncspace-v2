import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Kilpi } from "../kilpi/kilpi";
import type { Doc } from "./_generated/dataModel";
import { insertDefaultDocumentData } from "./document";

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
    const documentMetadataId = await ctx.db.insert("documentMetadata", {
      tenantId: decision.subject.tenantId,
      name,
      created_by: decision.subject._id,
    });
    await insertDefaultDocumentData(ctx, documentMetadataId, decision.subject.tenantId);
    return documentMetadataId;
  },
});

export const get = query({
  args: {
    documentMetadataId: v.id("documentMetadata"),
  },
  handler: async (ctx, args) => {
    // prettier-ignore
    const decision = await Kilpi.document.access({ documentMetadataId: args.documentMetadataId }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    const documentMetadataRaw = await ctx.db.get("documentMetadata", args.documentMetadataId);
    if (!documentMetadataRaw) {
      throw new Error("documents.ts: Document not found");
    }
    const documentMetadata = documentMetadataRaw as Omit<
      Doc<"documentMetadata">,
      "_creationTime" | "offer_id_pg" | "tenantId" | "_id"
    >;
    const documentData = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) =>
        q.eq("documentMetadataId", args.documentMetadataId),
      )
      .unique();
    if (!documentData) {
      throw new Error("documents.ts: Document data not found");
    }
    const totalNumberOfItems = Object.keys(documentData.row).length;
    return { ...documentMetadata, totalNumberOfItems };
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
    const documentData = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) =>
        q.eq("documentMetadataId", args.documentMetadataId),
      )
      .collect();
    for (const row of documentData) {
      await ctx.db.delete("documentData", row._id);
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
    const source = await ctx.db.get("documentMetadata", args.documentMetadataId);
    if (!source) {
      throw new Error("documents.ts: Document not found");
    }
    const sourceData = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) =>
        q.eq("documentMetadataId", args.documentMetadataId),
      )
      .unique();
    if (!sourceData) {
      throw new Error("documents.ts: Document data not found");
    }
    // The copy is a new document, so it does not inherit the migrated Postgres offer id.
    const newDocumentMetadataId = await ctx.db.insert("documentMetadata", {
      tenantId: source.tenantId,
      name: `${source.name} (kopio)`,
      created_by: decision.subject._id,
    });
    const { _id, _creationTime, offer_id_pg: _offerIdPg, ...data } = sourceData;
    await ctx.db.insert("documentData", { ...data, documentMetadataId: newDocumentMetadataId });
    return newDocumentMetadataId;
  },
});
