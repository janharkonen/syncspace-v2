import { mutation } from "./_generated/server";

export const migrateData = mutation({
  handler: async (ctx) => {
    const documentDataRows = await ctx.db.query("documentData").collect();
    for (const documentDataRow of documentDataRows) {
      await ctx.db.patch("documentData", documentDataRow._id, {
        row: undefined,
      });
    }
  },
});
