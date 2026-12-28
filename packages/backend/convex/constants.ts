import { v } from "convex/values";

// Every document is a checkbox list. The schema still has tenants.documentType, so this is its
// only value.
export const documentTypes = v.literal("LIST_WITH_CHECKBOXES");
