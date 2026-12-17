import type { QueryCtx } from "./_generated/server";

export function randomString(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < 8; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

export async function generateUniqueSlug(ctx: QueryCtx): Promise<string> {
  let slugSuffixCandidate = randomString();
  while (true) {
    const slug = `my-workspace-${slugSuffixCandidate}`;
    const existingTenant = await ctx.db
      .query("tenants")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!existingTenant) {
      return slug;
    }
    slugSuffixCandidate = `-${slugSuffixCandidate}`;
  }
}
