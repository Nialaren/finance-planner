import type { Kysely, Transaction } from "kysely";
import type { DatabaseSchema } from "../schema";
import { initialMigration } from "./001_initial";
import { accountedOccurrencesMigration } from "./002_accounted_occurrences";
import { actualBalancesMigration } from "./003_actual_balances";
import { scheduleProgressMigration } from "./004_schedule_progress";

export interface Migration {
  version: number;
  up(db: Transaction<DatabaseSchema>): Promise<void>;
}

export const migrations: readonly Migration[] = [
  initialMigration,
  accountedOccurrencesMigration,
  actualBalancesMigration,
  scheduleProgressMigration,
];

export async function runMigrations(
  db: Kysely<DatabaseSchema>,
  registered: readonly Migration[] = migrations,
): Promise<void> {
  for (let index = 0; index < registered.length; index++) {
    if (
      !Number.isSafeInteger(registered[index].version) ||
      registered[index].version <= (registered[index - 1]?.version ?? 0)
    ) {
      throw new Error(
        "Migration versions must be positive and strictly increasing",
      );
    }
  }

  await db.transaction().execute(async (trx) => {
    await trx.schema
      .createTable("schema_migrations")
      .ifNotExists()
      .addColumn("version", "integer", (column) => column.primaryKey())
      .execute();
    const applied = await trx
      .selectFrom("schema_migrations")
      .select("version")
      .orderBy("version")
      .execute();
    if (
      applied.some((row, index) => row.version !== registered[index]?.version)
    ) {
      throw new Error(
        "Database migration history does not match this application",
      );
    }
    for (const migration of registered.slice(applied.length)) {
      await migration.up(trx);
      await trx
        .insertInto("schema_migrations")
        .values({ version: migration.version })
        .execute();
    }
  });
}
