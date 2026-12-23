import { mutation } from "./_generated/server";
import type { ListWithCheckboxesDataRow } from "./constants";

export const migrateData = mutation({
  handler: async (ctx) => {
    const documentDataRows = await ctx.db.query("documentData").collect();
    for (const documentDataRow of documentDataRows) {
      if (!documentDataRow.row2) continue;
      const { row2, _id } = documentDataRow;
      const row: ListWithCheckboxesDataRow = {};
      let order = 0;
      for (const value of row2.listItems) {
        const key = crypto.randomUUID();
        row[key] = {
          checked: value.checked,
          text: value.text,
          order,
        };
        order++;
      }
      await ctx.db.patch("documentData", _id, {
        row,
        row2: undefined,
      });
    }
  },
});
