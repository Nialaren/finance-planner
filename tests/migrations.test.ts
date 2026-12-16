import { afterEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { Kysely, SqliteDialect, sql } from "kysely";
import {
  migrations,
  runMigrations,
  type Migration,
} from "../src/infrastructure/migrations";
import type { DatabaseSchema } from "../src/infrastructure/schema";

const connections: Kysely<DatabaseSchema>[] = [];

function database() {
  const db = new Kysely<DatabaseSchema>({
    dialect: new SqliteDialect({ database: new Database(":memory:") }),
  });
  connections.push(db);
  return db;
}

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(connections.splice(0).map((db) => db.destroy()));
});

describe("SQLite migrations", () => {
  it("starts legacy schedules on upgrade day without reposting existing entries", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-19T23:30:00Z"));
    const db = database();
    await runMigrations(db, migrations.slice(0, 3));
    const template = {
      id: "legacy",
      name: "Salary",
      direction: "income",
      amount: "20",
      currency: "CZK",
      date: "2025-01-20",
      frequency: "monthly",
      endDate: null,
    } as const;
    await db
      .insertInto("transactions")
      .values([
        template,
        { ...template, id: "already-posted" },
        { ...template, id: "recorded", frequency: null, date: "2026-01-20" },
      ])
      .execute();
    await sql`insert into accounted_occurrences values ('already-posted', '2026-01-20', 'recorded')`.execute(
      db,
    );
    await runMigrations(db);
    expect(
      await db.selectFrom("transactions").selectAll().execute(),
    ).toHaveLength(3);
    expect(
      await db
        .selectFrom("schedule_progress")
        .selectAll()
        .orderBy("templateId")
        .execute(),
    ).toEqual([
      { templateId: "already-posted", throughDate: "2026-01-20" },
      { templateId: "legacy", throughDate: "2026-01-19" },
    ]);
    expect(await db.introspection.getTables()).not.toContainEqual(
      expect.objectContaining({ name: "accounted_occurrences" }),
    );
  });

  it("applies new migrations once while preserving existing data", async () => {
    const db = database();
    await runMigrations(db);
    await db
      .insertInto("settings")
      .values({ key: "baseCurrency", value: "EUR" })
      .execute();
    const next: Migration = {
      version: 5,
      async up(trx) {
        await trx.schema
          .createTable("future_table")
          .addColumn("id", "integer")
          .execute();
      },
    };
    await runMigrations(db, [...migrations, next]);
    await runMigrations(db, [...migrations, next]);
    expect(
      await db.selectFrom("schema_migrations").selectAll().execute(),
    ).toEqual([1, 2, 3, 4, 5].map((version) => ({ version })));
    expect(await db.selectFrom("settings").selectAll().execute()).toEqual([
      { key: "baseCurrency", value: "EUR" },
    ]);
  });

  it("rolls back failed migrations and their history", async () => {
    const db = database();
    await runMigrations(db);
    const broken: Migration = {
      version: 5,
      async up(trx) {
        await trx.schema
          .createTable("unfinished")
          .addColumn("id", "integer")
          .execute();
        throw new Error("migration failed");
      },
    };
    await expect(runMigrations(db, [...migrations, broken])).rejects.toThrow(
      "migration failed",
    );
    const tables = await sql<{
      name: string;
    }>`select name from sqlite_master where name = 'unfinished'`.execute(db);
    expect(tables.rows).toEqual([]);
    expect(
      await db.selectFrom("schema_migrations").selectAll().execute(),
    ).toEqual([1, 2, 3, 4].map((version) => ({ version })));
  });

  it("refuses unknown or out-of-order migration histories", async () => {
    const db = database();
    await runMigrations(db);
    await db.insertInto("schema_migrations").values({ version: 99 }).execute();
    await expect(runMigrations(db)).rejects.toThrow("history does not match");
    await expect(
      runMigrations(db, [migrations[0], migrations[0]]),
    ).rejects.toThrow("strictly increasing");
  });
});
