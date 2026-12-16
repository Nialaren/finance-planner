import { sql } from "kysely";
import { todayInPrague } from "../../application/clock";
import type { Migration } from "./index";

export const scheduleProgressMigration: Migration = {
  version: 4,
  async up(trx) {
    await trx.schema
      .createTable("schedule_progress")
      .addColumn("templateId", "text", (c) =>
        c
          .primaryKey()
          .notNull()
          .references("transactions.id")
          .onDelete("cascade"),
      )
      .addColumn("throughDate", "text")
      .execute();
    await sql`
      insert into schedule_progress ("templateId", "throughDate")
      select t.id, max(date(${todayInPrague()}, '-1 day'), coalesce(max(a."occurrenceDate"), ''))
      from transactions t
      left join accounted_occurrences a on a."templateId" = t.id
      where t.frequency is not null
      group by t.id
    `.execute(trx);
    await trx.schema.dropTable("accounted_occurrences").execute();
  },
};
