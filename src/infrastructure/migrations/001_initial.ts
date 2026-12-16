import type { Migration } from "./index";

export const initialMigration: Migration = {
  version: 1,
  async up(trx) {
    await trx.schema
      .createTable("transactions")
      .addColumn("id", "text", (c) => c.primaryKey())
      .addColumn("name", "text", (c) => c.notNull())
      .addColumn("direction", "text", (c) => c.notNull())
      .addColumn("amount", "text", (c) => c.notNull())
      .addColumn("currency", "text", (c) => c.notNull())
      .addColumn("date", "text", (c) => c.notNull())
      .addColumn("frequency", "text")
      .addColumn("endDate", "text")
      .execute();
    await trx.schema
      .createTable("exceptions")
      .addColumn("transactionId", "text", (c) =>
        c.notNull().references("transactions.id").onDelete("cascade"),
      )
      .addColumn("date", "text", (c) => c.notNull())
      .addPrimaryKeyConstraint("exceptions_pk", ["transactionId", "date"])
      .execute();
    await trx.schema
      .createTable("settings")
      .addColumn("key", "text", (c) => c.primaryKey())
      .addColumn("value", "text", (c) => c.notNull())
      .execute();
    await trx.schema
      .createTable("rates")
      .addColumn("source", "text", (c) => c.notNull())
      .addColumn("target", "text", (c) => c.notNull())
      .addColumn("rate", "text", (c) => c.notNull())
      .addPrimaryKeyConstraint("rates_pk", ["source", "target"])
      .execute();
    await trx.schema
      .createTable("overrides")
      .addColumn("transactionId", "text", (c) =>
        c.notNull().references("transactions.id").onDelete("cascade"),
      )
      .addColumn("source", "text", (c) => c.notNull())
      .addColumn("target", "text", (c) => c.notNull())
      .addColumn("rate", "text", (c) => c.notNull())
      .addPrimaryKeyConstraint("overrides_pk", [
        "transactionId",
        "source",
        "target",
      ])
      .execute();
  },
};
