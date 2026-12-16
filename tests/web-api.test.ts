import { createServer, type Server } from "node:http";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { openSqlite } from "../src/infrastructure/sqlite";
import type { BudgetRepository } from "../src/application/repository";
import { createWebHandler } from "../src/web-api";

let server: Server;
let repository: BudgetRepository;
let root: string;
let today: string;

beforeEach(async () => {
  repository = await openSqlite(":memory:");
  today = "2026-01-20";
  server = createServer(createWebHandler(repository, { today: () => today }));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await repository.close();
});

async function call(path: string, method = "GET", data?: unknown) {
  const response = await fetch(root + path, {
    method,
    headers:
      data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  return { status: response.status, data: await response.json() };
}

describe("web API", () => {
  it("reconciles saved actual balances and rejects future observations", async () => {
    await repository.addTransaction({
      name: "Opening",
      direction: "income",
      amount: "100",
      currency: "CZK",
      date: "2026-01-01",
      frequency: null,
      endDate: null,
    });
    expect(
      (
        await call("/api/actual-balances", "PUT", {
          date: "2026-01-20",
          amount: "112.5",
          currency: "CZK",
        })
      ).status,
    ).toBe(200);
    let snapshot = (await call("/api/budget")).data;
    expect(snapshot.actual.balance).toBe("112.5");
    expect(snapshot.reconciliation.difference).toBe("12.5");
    await repository.addTransaction({
      name: "Late cash expense",
      direction: "expense",
      amount: "2.5",
      currency: "CZK",
      date: "2026-01-10",
      frequency: null,
      endDate: null,
    });
    snapshot = (await call("/api/budget")).data;
    expect(snapshot.actual.balance).toBe("112.5");
    expect(snapshot.reconciliation.difference).toBe("15");
    expect(
      (
        await call("/api/actual-balances", "PUT", {
          date: "2026-01-21",
          amount: "112.5",
          currency: "CZK",
        })
      ).status,
    ).toBe(400);
  });

  it("serves the application shell for direct navigation to standalone views", async () => {
    const directory = mkdtempSync(join(tmpdir(), "finance-web-"));
    const index = join(directory, "index.html");
    writeFileSync(index, "<!doctype html><title>Finance Planner</title>");
    const staticServer = createServer(
      createWebHandler(repository, { staticDir: directory }),
    );
    try {
      await new Promise<void>((resolve) =>
        staticServer.listen(0, "127.0.0.1", resolve),
      );
      const port = (staticServer.address() as AddressInfo).port;
      for (const path of [
        "/transactions",
        "/transactions/month?month=2026-02",
        "/transactions/00000000-0000-4000-8000-000000000001",
        "/transactions/new",
        "/transactions/scheduled",
        "/transactions/recurring",
        "/preferences",
      ]) {
        const response = await fetch(`http://127.0.0.1:${port}${path}`);
        expect(response.status).toBe(200);
        expect(await response.text()).toContain("Finance Planner");
      }
    } finally {
      await new Promise<void>((resolve, reject) =>
        staticServer.close((error) => (error ? reject(error) : resolve())),
      );
      unlinkSync(index);
      rmdirSync(directory);
    }
  });

  it("returns, validates, and clears the dashboard balance date", async () => {
    expect((await call("/api/budget")).data.dashboardBalanceDate).toBeNull();
    const save = (balanceDate: string | null) =>
      call("/api/settings/dashboard", "PUT", { balanceDate });
    expect((await save("2026-03-15")).status).toBe(200);
    expect((await save("2026-02-30")).status).toBe(400);
    expect((await call("/api/budget")).data.dashboardBalanceDate).toBe(
      "2026-03-15",
    );
    expect((await save(null)).status).toBe(200);
    expect((await call("/api/budget")).data.dashboardBalanceDate).toBeNull();
  });

  it("posts due payments automatically and applies skips to forecasts", async () => {
    const created = await call("/api/transactions", "POST", {
      name: "Salary",
      direction: "income",
      amount: "10.1",
      currency: "EUR",
      date: "2026-01-15",
      frequency: "monthly",
      endDate: null,
    });
    expect(created.status).toBe(201);
    const id = created.data.id as string;
    let snapshot = (await call("/api/budget")).data;
    expect(snapshot.actual.missingCurrencies).toEqual(["EUR"]);
    expect(snapshot.forecast[3].balance).toBeNull();
    expect(snapshot.forecast[4].missingCurrencies).toEqual(["EUR"]);

    expect(
      (
        await call("/api/rates", "PUT", {
          source: "EUR",
          target: "CZK",
          rate: "25",
        })
      ).status,
    ).toBe(200);
    snapshot = (await call("/api/budget")).data;
    expect(snapshot.actual.balance).toBe("252.5");
    expect(snapshot.forecast[4].balance).toBe("505");

    await call(`/api/transactions/${id}/override`, "PUT", {
      target: "CZK",
      rate: "20",
    });
    await call(`/api/transactions/${id}/skip`, "POST", { date: "2026-02-15" });
    snapshot = (await call("/api/budget")).data;
    expect(snapshot.forecast[4].balance).toBe("252.5");
    expect(snapshot.exceptions[id]).toEqual(["2026-02-15"]);
    expect(snapshot.occurrences[id]).not.toContain("2026-01-15");
    expect(snapshot.occurrences[id]).not.toContain("2026-02-15");
    await call(`/api/transactions/${id}/override`, "DELETE", { target: "CZK" });
    expect((await call("/api/budget")).data.actual.balance).toBe("252.5");
    await call("/api/settings/base", "PUT", { currency: "USD" });
    expect((await call("/api/budget")).data.actual.balance).toBeNull();
    await call(`/api/transactions/${id}`, "DELETE");
    snapshot = (await call("/api/budget")).data;
    expect(snapshot.transactions).toHaveLength(1);
    expect(snapshot.actual.balance).toBeNull();
  });

  it("posts at the due date and treats posted payments as independent transactions", async () => {
    const item = await repository.addTransaction({
      name: "Salary",
      direction: "income",
      amount: "10",
      currency: "CZK",
      date: "2026-01-21",
      frequency: "monthly",
      endDate: null,
    });
    let snapshot = (await call("/api/budget")).data;
    expect(snapshot.actual.balance).toBe("0");
    expect(snapshot.forecast[3].balance).toBe("10");
    expect(snapshot.occurrences[item.id]).toContain("2026-01-21");
    today = "2026-01-21";
    snapshot = (await call("/api/budget")).data;
    const recorded = snapshot.transactions.find(
      (entry: { id: string }) => entry.id !== item.id,
    );
    expect(recorded).toMatchObject({ date: today, frequency: null });
    expect(snapshot.occurrences[item.id]).not.toContain(today);
    expect(snapshot.actual.balance).toBe("10");
    expect(snapshot.forecast[3].balance).toBe("10");
    const changed = { ...item, name: "New salary", amount: "20" };
    expect(
      (await call(`/api/transactions/${item.id}`, "PUT", changed)).status,
    ).toBe(200);
    snapshot = (await call("/api/budget")).data;
    expect(snapshot.actual.balance).toBe("10");
    expect(snapshot.forecast[4].balance).toBe("30");
    expect(
      snapshot.transactions.find(
        (entry: { id: string }) => entry.id === recorded.id,
      ).name,
    ).toBe("Salary");
    expect(
      (
        await call(`/api/transactions/${item.id}/skip`, "POST", {
          date: today,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(`/api/transactions/${item.id}`, "PUT", {
          ...changed,
          frequency: null,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(`/api/transactions/${recorded.id}`, "PUT", {
          ...recorded,
          amount: "12",
        })
      ).status,
    ).toBe(200);
    expect((await call("/api/budget")).data.actual.balance).toBe("12");
    await call(`/api/transactions/${recorded.id}`, "DELETE");
    expect((await call("/api/budget")).data.actual.balance).toBe("0");
    today = "2026-02-21";
    expect((await call("/api/budget")).data.actual.balance).toBe("20");
    await call(`/api/transactions/${item.id}`, "DELETE");
    snapshot = (await call("/api/budget")).data;
    expect(snapshot.actual.balance).toBe("20");
    expect(snapshot.transactions).toHaveLength(1);
  });

  it("rejects malformed input, non-occurrences, and cross-origin requests", async () => {
    expect((await call("/api/transactions", "POST", { name: "" })).status).toBe(
      400,
    );
    const item = await repository.addTransaction({
      name: "Rent",
      direction: "expense",
      amount: "10",
      currency: "CZK",
      date: "2026-01-01",
      frequency: "monthly",
      endDate: null,
    });
    expect(
      (
        await call(`/api/transactions/${item.id}/skip`, "POST", {
          date: "2026-02-02",
        })
      ).status,
    ).toBe(400);
    const response = await fetch(`${root}/api/settings/base`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://example.com",
      },
      body: JSON.stringify({ currency: "USD" }),
    });
    expect(response.status).toBe(403);
    expect(await repository.getBaseCurrency()).toBe("CZK");
  });
});
