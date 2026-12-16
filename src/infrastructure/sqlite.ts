import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import type { BudgetRepository } from "../application/repository";
import { InputError } from "../application/errors";
import { runMigrations } from "./migrations";
import type { DatabaseSchema } from "./schema";
import {
  actualBalanceInputSchema,
  currencySchema,
  dateSchema,
  decimalSchema,
  isScheduledOn,
  occurrencesThrough,
  transactionInputSchema,
  type ExchangeRate,
  type RateOverride,
  type TransactionInput,
} from "../domain/transactions";

export async function openSqlite(path: string): Promise<BudgetRepository> {
  if (!path.trim()) throw new Error("DATABASE_PATH must not be empty");
  const sqlite = new Database(path);
  sqlite.pragma("foreign_keys = ON");
  const db = new Kysely<DatabaseSchema>({
    dialect: new SqliteDialect({ database: sqlite }),
  });
  try {
    await runMigrations(db);
  } catch (error) {
    await db.destroy();
    throw error;
  }

  async function getSetting(key: string) {
    const row = await db
      .selectFrom("settings")
      .select("value")
      .where("key", "=", key)
      .executeTakeFirst();
    return row?.value ?? null;
  }

  async function setSetting(key: string, value: string) {
    await db
      .insertInto("settings")
      .values({ key, value })
      .onConflict((conflict) => conflict.column("key").doUpdateSet({ value }))
      .execute();
  }

  return {
    async addTransaction(input: TransactionInput) {
      const transaction = {
        ...transactionInputSchema.parse(input),
        id: randomUUID(),
      };
      await db.insertInto("transactions").values(transaction).execute();
      return transaction;
    },
    async listTransactions() {
      return db
        .selectFrom("transactions")
        .selectAll()
        .orderBy("date")
        .execute();
    },
    async updateTransaction(id: string, input: TransactionInput) {
      const values = transactionInputSchema.parse(input);
      return db.transaction().execute(async (trx) => {
        const existing = await trx
          .selectFrom("transactions")
          .selectAll()
          .where("id", "=", id)
          .executeTakeFirst();
        if (!existing) return null;
        if (Boolean(existing.frequency) !== Boolean(values.frequency)) {
          throw new InputError(
            "A recurring template cannot be converted to a one-time transaction or vice versa",
          );
        }
        await trx
          .updateTable("transactions")
          .set(values)
          .where("id", "=", id)
          .execute();
        return { ...values, id };
      });
    },
    async deleteTransaction(id: string) {
      const result = await db
        .deleteFrom("transactions")
        .where("id", "=", id)
        .executeTakeFirst();
      return result.numDeletedRows > 0n;
    },
    async skipOccurrence(id: string, date: string, today: string) {
      dateSchema.parse(date);
      if (date <= today) {
        throw new InputError("Only future scheduled dates can be skipped");
      }
      await db.transaction().execute(async (trx) => {
        const transaction = await trx
          .selectFrom("transactions")
          .selectAll()
          .where("id", "=", id)
          .executeTakeFirst();
        if (!transaction?.frequency || !isScheduledOn(transaction, date)) {
          throw new InputError("Occurrence does not exist");
        }
        const progress = await trx
          .selectFrom("schedule_progress")
          .select("throughDate")
          .where("templateId", "=", id)
          .executeTakeFirst();
        if (progress?.throughDate && date <= progress.throughDate)
          throw new InputError(
            "This scheduled date has already been processed",
          );
        await trx
          .insertInto("exceptions")
          .values({ transactionId: id, date })
          .onConflict((conflict) =>
            conflict.columns(["transactionId", "date"]).doNothing(),
          )
          .execute();
      });
    },
    async postScheduledTransactions(today: string) {
      dateSchema.parse(today);
      await db.transaction().execute(async (trx) => {
        // Take SQLite's write lock before reading any dates or templates.
        await trx
          .insertInto("schedule_progress")
          .columns(["templateId"])
          .expression((eb) =>
            eb
              .selectFrom("transactions")
              .select("id")
              .where("frequency", "is not", null),
          )
          .onConflict((conflict) => conflict.column("templateId").doNothing())
          .execute();
        const templates = await trx
          .selectFrom("transactions")
          .innerJoin("schedule_progress", "templateId", "transactions.id")
          .selectAll("transactions")
          .select("throughDate")
          .where((eb) =>
            eb.or([
              eb("throughDate", "is", null),
              eb("throughDate", "<", today),
            ]),
          )
          .execute();
        for (const { throughDate, ...template } of templates) {
          const skipped = await trx
            .selectFrom("exceptions")
            .select("date")
            .where("transactionId", "=", template.id)
            .execute();
          const due = occurrencesThrough(
            template,
            today,
            new Set(skipped.map(({ date }) => date)),
            throughDate,
          );
          if (due.length) {
            const overrides = await trx
              .selectFrom("overrides")
              .select(["source", "target", "rate"])
              .where("transactionId", "=", template.id)
              .where("source", "=", template.currency)
              .execute();
            for (const { occurrenceDate, ...entry } of due) {
              const id = randomUUID();
              await trx
                .insertInto("transactions")
                .values({
                  ...entry,
                  id,
                  date: occurrenceDate,
                  frequency: null,
                  endDate: null,
                })
                .execute();
              if (overrides.length) {
                await trx
                  .insertInto("overrides")
                  .values(
                    overrides.map((rate) => ({ ...rate, transactionId: id })),
                  )
                  .execute();
              }
            }
          }
          await trx
            .updateTable("schedule_progress")
            .set({ throughDate: today })
            .where("templateId", "=", template.id)
            .execute();
        }
      });
    },
    async listScheduleProgress() {
      const rows = await db
        .selectFrom("schedule_progress")
        .selectAll()
        .execute();
      return Object.fromEntries(
        rows.flatMap(({ templateId, throughDate }) =>
          throughDate === null ? [] : [[templateId, throughDate]],
        ),
      );
    },
    async listExceptions() {
      const rows = await db.selectFrom("exceptions").selectAll().execute();
      const result: Record<string, string[]> = {};
      for (const row of rows) (result[row.transactionId] ??= []).push(row.date);
      return result;
    },
    async listActualBalances() {
      return db
        .selectFrom("actual_balances")
        .selectAll()
        .orderBy("date")
        .execute();
    },
    async setActualBalance(input) {
      const actualBalance = actualBalanceInputSchema.parse(input);
      await db
        .insertInto("actual_balances")
        .values(actualBalance)
        .onConflict((conflict) =>
          conflict.column("date").doUpdateSet({
            amount: actualBalance.amount,
            currency: actualBalance.currency,
          }),
        )
        .execute();
      return actualBalance;
    },
    async deleteActualBalance(date: string) {
      const validDate = dateSchema.parse(date);
      const result = await db
        .deleteFrom("actual_balances")
        .where("date", "=", validDate)
        .executeTakeFirst();
      return result.numDeletedRows > 0n;
    },
    async getBaseCurrency() {
      return (await getSetting("baseCurrency")) ?? "CZK";
    },
    async setBaseCurrency(currency: string) {
      await setSetting("baseCurrency", currencySchema.parse(currency));
    },
    getDashboardBalanceDate() {
      return getSetting("dashboardBalanceDate");
    },
    async setDashboardBalanceDate(date: string | null) {
      if (date === null) {
        await db
          .deleteFrom("settings")
          .where("key", "=", "dashboardBalanceDate")
          .execute();
      } else {
        await setSetting("dashboardBalanceDate", dateSchema.parse(date));
      }
    },
    async listRates() {
      return db.selectFrom("rates").selectAll().execute();
    },
    async setRate(input: ExchangeRate) {
      const rate = {
        source: currencySchema.parse(input.source),
        target: currencySchema.parse(input.target),
        rate: decimalSchema.parse(input.rate),
      };
      if (rate.source === rate.target)
        throw new Error("Rate currencies must differ");
      await db
        .insertInto("rates")
        .values(rate)
        .onConflict((conflict) =>
          conflict
            .columns(["source", "target"])
            .doUpdateSet({ rate: rate.rate }),
        )
        .execute();
    },
    async listOverrides() {
      return db.selectFrom("overrides").selectAll().execute();
    },
    async setOverride(input: RateOverride) {
      const rate = {
        transactionId: input.transactionId,
        source: currencySchema.parse(input.source),
        target: currencySchema.parse(input.target),
        rate: decimalSchema.parse(input.rate),
      };
      const transaction = await db
        .selectFrom("transactions")
        .select("currency")
        .where("id", "=", input.transactionId)
        .executeTakeFirst();
      if (
        !transaction ||
        transaction.currency !== rate.source ||
        rate.source === rate.target
      )
        throw new Error("Invalid transaction rate pair");
      await db
        .insertInto("overrides")
        .values(rate)
        .onConflict((conflict) =>
          conflict
            .columns(["transactionId", "source", "target"])
            .doUpdateSet({ rate: rate.rate }),
        )
        .execute();
    },
    async deleteOverride(
      transactionId: string,
      source: string,
      target: string,
    ) {
      currencySchema.parse(source);
      currencySchema.parse(target);
      await db
        .deleteFrom("overrides")
        .where("transactionId", "=", transactionId)
        .where("source", "=", source)
        .where("target", "=", target)
        .execute();
    },
    async close() {
      await db.destroy();
    },
  };
}
