import { mutation } from "./_generated/server";
import type { ListWithCheckboxesDataRow } from "./constants";

export const migrateData = mutation({
  handler: async (ctx) => {
    const documentDataRows = await ctx.db.query("documentData").collect();
    for (const documentDataRow of documentDataRows) {
      const { row2, ...rest } = documentDataRow;
      const row: ListWithCheckboxesDataRow = {};
      let order = 0;
      for (const [_, value] of Object.entries(row2.listItems)) {
        const key = crypto.randomUUID();
        row[key] = {
          checked: value.checked,
          text: value.text,
          order,
        };
        order++;
      }
      await ctx.db.patch("documentData", rest._id, {
        row,
      });
    }
  },
});
