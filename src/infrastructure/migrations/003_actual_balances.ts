import type { Migration } from "./index";

export const actualBalancesMigration: Migration = {
  version: 3,
  async up(trx) {
    await trx.schema
      .createTable("actual_balances")
      .addColumn("date", "text", (column) => column.primaryKey())
      .addColumn("amount", "text", (column) => column.notNull())
      .addColumn("currency", "text", (column) => column.notNull())
      .execute();
  },
};
