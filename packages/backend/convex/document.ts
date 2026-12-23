import { v } from "convex/values";
import { query, mutation, type MutationCtx } from "./_generated/server";
import { Kilpi } from "../kilpi/kilpi";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { applyRowPatch, listWithCheckboxesRowPatch } from "./constants";

export const get = query({
  args: {
    documentMetadataId: v.id("documentMetadata"),
  },
  returns: v.union(schema.tables.documentData.validator, v.literal("DOCUMENT_NOT_FOUND")),
  handler: async (ctx, args) => {
    // prettier-ignore
    const decision = await Kilpi.document.access({ documentMetadataId: args.documentMetadataId }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    const document = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) =>
        q.eq("documentMetadataId", args.documentMetadataId),
      )
      .unique();
    if (!document) {
      return "DOCUMENT_NOT_FOUND";
    }
    // Strip system fields so the result matches the `returns` validator
    const { _id, _creationTime, ...documentData } = document;
    return documentData;
  },
});

export const update = mutation({
  args: {
    documentMetadataId: v.id("documentMetadata"),
    rowPatch: listWithCheckboxesRowPatch,
  },
  handler: async (ctx, args) => {
    const { documentMetadataId, rowPatch } = args;
    // prettier-ignore
    const decision = await Kilpi.document.access({ documentMetadataId }).authorize({ ctx });
    if (!decision.granted) {
      throw new Error("documents.ts: " + (decision.message ?? "Access denied"));
    }
    const documentRaw = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) => q.eq("documentMetadataId", documentMetadataId))
      .unique();
    if (!documentRaw) {
      throw new Error("documents.ts: Document not found");
    }
    // Merge into the current row here, inside the transaction: `patch` replaces `row` as a
    // whole, so a row merged by the client would overwrite concurrent edits of other clients
    await ctx.db.patch(documentRaw._id, { row: applyRowPatch(documentRaw.row, rowPatch) });
  },
});

export async function insertDefaultDocumentData(
  ctx: MutationCtx,
  documentMetadataId: Id<"documentMetadata">,
  tenantId: Id<"tenants">,
) {
  const tenant = await ctx.db.get("tenants", tenantId);
  if (!tenant) {
    throw new Error("documents.ts: Tenant not found");
  }
  await ctx.db.insert("documentData", {
    documentMetadataId,
    documentType: tenant.documentType,
    row: {},
  });
}
