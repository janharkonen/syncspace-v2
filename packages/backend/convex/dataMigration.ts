import { mutation } from "./_generated/server";

export const migrateData = mutation({
  handler: async (ctx) => {
    const documentDataRows = await ctx.db.query("documentData").collect();
    for (const documentDataRow of documentDataRows) {
      const { row, ...rest } = documentDataRow;
      await ctx.db.patch("documentData", rest._id, {
        row2: row,
      });
    }
  },
});
