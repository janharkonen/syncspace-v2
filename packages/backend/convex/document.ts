import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { Kilpi } from "../kilpi/kilpi";
import schema from "./schema";

/**
 * The document, if it's public or the signed-in user belongs to its tenant; otherwise null.
 * Public documents are open to anyone with the link, signed in or not, for reading and for
 * editing the list. Everything else about a document (documentMetadata.ts) is only for the tenant.
 */
async function findAccessibleDocument(
  ctx: QueryCtx | MutationCtx,
  documentMetadataId: Id<"documentMetadata">,
): Promise<Doc<"documentMetadata"> | null> {
  const documentMetadata = await ctx.db.get("documentMetadata", documentMetadataId);
  if (!documentMetadata || documentMetadata.public) {
    return documentMetadata;
  }
  // Kilpi throws when nobody is signed in
  if (!(await ctx.auth.getUserIdentity())) {
    return null;
  }
  const decision = await Kilpi.document.access({ documentMetadataId }).authorize({ ctx });
  return decision.granted ? documentMetadata : null;
}

/** The list and its settings. Readable without signing in when the document is public. */
export const get = query({
  // Any string, since the id comes from the URL
  args: { documentMetadataId: v.string() },
  returns: v.union(
    v.object({
      name: v.string(),
      public: v.boolean(),
      checked: schema.tables.documentMetadata.validator.fields.checked,
      items: v.array(
        v.object({
          _id: v.id("documentData"),
          checked: v.union(v.boolean(), v.string()),
          text: v.string(),
          order: v.number(),
        }),
      ),
    }),
    v.literal("DOCUMENT_NOT_FOUND"),
  ),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("documentMetadata", args.documentMetadataId);
    const documentMetadata = id && (await findAccessibleDocument(ctx, id));
    if (!documentMetadata) {
      return "DOCUMENT_NOT_FOUND";
    }
    const items = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) => q.eq("documentMetadataId", documentMetadata._id))
      .collect();
    items.sort((a, b) => a.order - b.order);
    // Visitors can call this, so return only what the page shows
    return {
      name: documentMetadata.name,
      public: documentMetadata.public,
      checked: documentMetadata.checked,
      items: items.map(({ _id, checked, text, order }) => ({ _id, checked, text, order })),
    };
  },
});

/** Adds an empty item. The client picks an `order` between the items it's added between. */
export const addItem = mutation({
  args: { documentMetadataId: v.id("documentMetadata"), order: v.number() },
  returns: v.id("documentData"),
  handler: async (ctx, args) => {
    if (!(await findAccessibleDocument(ctx, args.documentMetadataId))) {
      throw new Error("document.ts: Document not found");
    }
    if (!Number.isFinite(args.order)) {
      throw new Error("document.ts: Invalid order");
    }
    const itemId = await ctx.db.insert("documentData", { ...args, checked: false, text: "" });
    const items = await ctx.db
      .query("documentData")
      .withIndex("by_documentMetadataId", (q) =>
        q.eq("documentMetadataId", args.documentMetadataId),
      )
      .collect();
    // Two people adding to the same spot, or halving the same gap until floats run out, give
    // equal orders. Renumber the list then: the sort is stable, so the newest item goes last.
    if (items.some((item) => item._id !== itemId && item.order === args.order)) {
      items.sort((a, b) => a.order - b.order);
      for (const [index, item] of items.entries()) {
        await ctx.db.patch("documentData", item._id, { order: index + 1 });
      }
    }
    return itemId;
  },
});

export const updateItem = mutation({
  args: {
    itemId: v.id("documentData"),
    text: v.optional(v.string()),
    checked: v.optional(v.union(v.boolean(), v.string())),
  },
  returns: v.null(),
  handler: async (ctx, { itemId, ...patch }) => {
    const item = await ctx.db.get("documentData", itemId);
    if (!item) {
      // Someone else deleted the item while it was being edited
      return null;
    }
    const documentMetadata = await findAccessibleDocument(ctx, item.documentMetadataId);
    if (!documentMetadata) {
      throw new Error("document.ts: Document not found");
    }
    const { checked } = patch;
    const isValidChecked =
      documentMetadata.checked === "boolean"
        ? typeof checked !== "string"
        : typeof checked === "string"
          ? documentMetadata.checked.includes(checked)
          : !checked;
    if (!isValidChecked) {
      throw new Error("document.ts: Value doesn't match the document's checkbox setting");
    }
    await ctx.db.patch("documentData", itemId, patch);
    return null;
  },
});

/** Moves an item right below `previousItemId`, or to the top of the list when it's null. */
export const moveItem = mutation({
  args: {
    itemId: v.id("documentData"),
    previousItemId: v.union(v.id("documentData"), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, { itemId, previousItemId }) => {
    const movedItem = await ctx.db.get("documentData", itemId);
    if (!movedItem) {
      // Someone else deleted the item while it was being moved
      return null;
    }
    const { documentMetadataId } = movedItem;
    if (!(await findAccessibleDocument(ctx, documentMetadataId))) {
      throw new Error("document.ts: Document not found");
    }
    const items = (
      await ctx.db
        .query("documentData")
        .withIndex("by_documentMetadataId", (q) => q.eq("documentMetadataId", documentMetadataId))
        .collect()
    )
      .filter((item) => item._id !== itemId)
      .sort((a, b) => a.order - b.order);
    const previousIndex = items.findIndex((item) => item._id === previousItemId);
    if (previousItemId !== null && previousIndex === -1) {
      // The item above the new place was deleted meanwhile, so keep the old place
      return null;
    }
    const previousOrder = items[previousIndex]?.order ?? -Infinity;
    const nextOrder = items[previousIndex + 1]?.order ?? Infinity;
    const order =
      nextOrder === Infinity
        ? previousOrder + 1
        : previousOrder === -Infinity
          ? nextOrder - 1
          : (previousOrder + nextOrder) / 2;
    if (order > previousOrder && order < nextOrder) {
      await ctx.db.patch("documentData", itemId, { order });
      return null;
    }
    // No number fits in between, or the item is alone in the list: renumber everything
    items.splice(previousIndex + 1, 0, movedItem);
    for (const [index, item] of items.entries()) {
      await ctx.db.patch("documentData", item._id, { order: index + 1 });
    }
    return null;
  },
});

export const removeItem = mutation({
  args: { itemId: v.id("documentData") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const item = await ctx.db.get("documentData", args.itemId);
    if (!item) {
      return null;
    }
    if (!(await findAccessibleDocument(ctx, item.documentMetadataId))) {
      throw new Error("document.ts: Document not found");
    }
    await ctx.db.delete("documentData", args.itemId);
    return null;
  },
});
