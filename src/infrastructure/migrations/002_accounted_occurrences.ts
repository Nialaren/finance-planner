import type { Migration } from "./index";

export const accountedOccurrencesMigration: Migration = {
  version: 2,
  async up(trx) {
    await trx.schema
      .createTable("accounted_occurrences")
      .addColumn("templateId", "text", (c) =>
        c.references("transactions.id").onDelete("set null"),
      )
      .addColumn("occurrenceDate", "text", (c) => c.notNull())
      .addColumn("transactionId", "text", (c) =>
        c.primaryKey().references("transactions.id").onDelete("cascade"),
      )
      .addUniqueConstraint("accounted_template_date", [
        "templateId",
        "occurrenceDate",
      ])
      .execute();
  },
};
