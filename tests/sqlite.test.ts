import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openSqlite } from "../src/infrastructure/sqlite";
import type { BudgetRepository } from "../src/application/repository";

let repository: BudgetRepository | undefined;

afterEach(async () => {
  await repository?.close();
  repository = undefined;
});

describe("SQLite repository", () => {
  it("stores and replaces exact actual balances by date", async () => {
    repository = await openSqlite(":memory:");
    await repository.setActualBalance({
      date: "2026-01-20",
      amount: "-123.4500",
      currency: "CZK",
    });
    await repository.setActualBalance({
      date: "2026-01-20",
      amount: "0",
      currency: "CZK",
    });
    expect(await repository.listActualBalances()).toEqual([
      { date: "2026-01-20", amount: "0", currency: "CZK" },
    ]);
    expect(await repository.deleteActualBalance("2026-01-20")).toBe(true);
    expect(await repository.deleteActualBalance("2026-01-20")).toBe(false);
  });

  it("catches up due dates once, skipping exclusions and copying rate overrides", async () => {
    repository = await openSqlite(":memory:");
    const template = await repository.addTransaction({
      name: "Salary",
      direction: "income",
      amount: "10",
      currency: "EUR",
      date: "2026-01-15",
      frequency: "monthly",
      endDate: "2026-03-15",
    });
    await repository.setOverride({
      transactionId: template.id,
      source: "EUR",
      target: "CZK",
      rate: "24",
    });
    await repository.skipOccurrence(template.id, "2026-02-15", "2026-01-20");
    await repository.postScheduledTransactions("2026-01-20");
    const [recorded] = (await repository.listTransactions()).filter(
      (entry) => !entry.frequency,
    );
    expect(recorded).toMatchObject({ date: "2026-01-15", endDate: null });
    await repository.setOverride({
      transactionId: template.id,
      source: "EUR",
      target: "CZK",
      rate: "30",
    });
    expect(await repository.listOverrides()).toContainEqual({
      transactionId: recorded.id,
      source: "EUR",
      target: "CZK",
      rate: "24",
    });
    await repository.postScheduledTransactions("2026-04-20");
    await repository.postScheduledTransactions("2026-04-20");
    await repository.deleteTransaction(template.id);
    const entries = await repository.listTransactions();
    expect(entries).toEqual([
      recorded,
      { ...recorded, id: expect.any(String), date: "2026-03-15" },
    ]);
    expect(await repository.listScheduleProgress()).toEqual({});
  });

  it("never recreates a deleted payment, including after reopening the database", async () => {
    const directory = mkdtempSync(join(tmpdir(), "finance-planner-test-"));
    const path = join(directory, "budget.sqlite");
    try {
      repository = await openSqlite(path);
      const template = await repository.addTransaction({
        name: "Pay",
        direction: "income",
        amount: "12.34",
        currency: "CZK",
        date: "2026-01-01",
        frequency: "monthly",
        endDate: null,
      });
      await repository.postScheduledTransactions("2026-01-01");
      const recorded = (await repository.listTransactions()).find(
        (entry) => !entry.frequency,
      )!;
      await repository.deleteTransaction(recorded.id);
      await repository.setDashboardBalanceDate("2026-03-15");
      await repository.close();
      repository = await openSqlite(path);
      await repository.postScheduledTransactions("2026-01-20");
      expect(await repository.listTransactions()).toEqual([template]);
      await repository.postScheduledTransactions("2026-02-01");
      expect(await repository.listTransactions()).toEqual([
        template,
        { ...recorded, id: expect.any(String), date: "2026-02-01" },
      ]);
      expect(await repository.getDashboardBalanceDate()).toBe("2026-03-15");
    } finally {
      await repository?.close();
      repository = undefined;
      unlinkSync(path);
      rmdirSync(directory);
    }
  });

  it("persists exact amounts, settings, rates, exceptions and cascading deletes", async () => {
    repository = await openSqlite(":memory:");
    const item = await repository.addTransaction({
      name: "Rent",
      direction: "expense",
      amount: "123456789012345678.123456789012",
      currency: "EUR",
      date: "2024-01-31",
      frequency: "monthly",
      endDate: null,
    });
    expect((await repository.listTransactions())[0].amount).toBe(
      "123456789012345678.123456789012",
    );
    expect(await repository.getBaseCurrency()).toBe("CZK");
    await repository.setBaseCurrency("USD");
    expect(await repository.getBaseCurrency()).toBe("USD");
    await repository.setRate({
      source: "EUR",
      target: "USD",
      rate: "1.234567890123",
    });
    await repository.setOverride({
      transactionId: item.id,
      source: "EUR",
      target: "USD",
      rate: "1.1",
    });
    expect(await repository.listRates()).toEqual([
      { source: "EUR", target: "USD", rate: "1.234567890123" },
    ]);
    await repository.skipOccurrence(item.id, "2024-02-29", "2024-01-31");
    await repository.skipOccurrence(item.id, "2024-02-29", "2024-01-31");
    await expect(
      repository.skipOccurrence(item.id, "2024-02-28", "2024-01-31"),
    ).rejects.toThrow();
    expect(await repository.listExceptions()).toEqual({
      [item.id]: ["2024-02-29"],
    });
    expect(await repository.deleteTransaction(item.id)).toBe(true);
    expect(await repository.listExceptions()).toEqual({});
    expect(await repository.listOverrides()).toEqual([]);
    expect(await repository.deleteTransaction(item.id)).toBe(false);
  });
});
