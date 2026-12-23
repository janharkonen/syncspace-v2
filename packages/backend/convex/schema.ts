import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  documentTypes,
  listWithCheckboxesDataRowOld,
  documentTypeLiteral,
  documentTypeUnion,
} from "./constants";

export default defineSchema({
  users: defineTable(
    v.union(
      v.object({
        clerkId: v.string(),
        email: v.string(),
        name: v.string(),
        phone: v.optional(v.string()),
        type: v.literal("user"),
      }),
      v.object({
        clerkId: v.string(),
        email: v.string(),
        name: v.string(),
        phone: v.optional(v.string()),
        type: v.literal("superadmin"),
        impersonateId: v.optional(v.id("users")),
      }),
    ),
  ).index("by_clerkId", ["clerkId"]),
  tenants: defineTable({
    name: v.string(),
    slug: v.string(),
    documentType: documentTypes,
    imageUrl: v.optional(v.string()),
  }).index("by_slug", ["slug"]),
  linksUsersTenants: defineTable({
    userId: v.id("users"),
    tenantId: v.id("tenants"),
  })
    .index("by_userId", ["userId"])
    .index("by_tenantId", ["tenantId"])
    .index("by_userId_tenantId", ["userId", "tenantId"]),
  documentMetadata: defineTable({
    tenantId: v.id("tenants"),
    name: v.string(),
    offer_id_pg: v.optional(v.number()), // FROM PG
    created_by: v.optional(v.id("users")),
  })
    .index("by_offer_id_pg", ["offer_id_pg"])
    .index("by_tenantId", ["tenantId"]),
  documentData: defineTable(
    documentTypeUnion([
      v.object({
        documentType: documentTypeLiteral("LIST_WITH_CHECKBOXES"),
        documentMetadataId: v.id("documentMetadata"),
        offer_id_pg: v.optional(v.number()), // FROM PG
        row: listWithCheckboxesDataRowOld,
        row2: listWithCheckboxesDataRowOld.optional(),
      }),
    ]),
  ).index("by_documentMetadataId", ["documentMetadataId"]),
});
