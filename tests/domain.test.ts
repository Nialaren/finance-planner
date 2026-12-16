import { describe, expect, it } from "vitest";
import {
  balanceAtDate,
  balanceOn,
  forecast,
  monthWindow,
  occurrencesThrough,
  reconciliation,
  transactionInputSchema,
  type Transaction,
} from "../src/domain/transactions";

const salary: Transaction = {
  id: "salary",
  name: "Salary",
  direction: "income",
  amount: "10.12",
  currency: "EUR",
  date: "2024-01-31",
  frequency: "monthly",
  endDate: null,
};

describe("transactions and forecasts", () => {
  it("reconciles the latest actual balance and recomputes unknown changes", () => {
    const opening: Transaction = {
      ...salary,
      id: "opening",
      currency: "CZK",
      amount: "100",
      date: "2025-01-01",
      frequency: null,
    };
    const actualBalances = [
      { date: "2025-01-10", amount: "112.5", currency: "CZK" },
    ];
    expect(
      reconciliation(
        [opening],
        {},
        "CZK",
        [],
        [],
        actualBalances,
        "2025-01-10",
      ),
    ).toMatchObject({ difference: "12.5" });
    expect(
      balanceAtDate(
        [opening],
        {},
        "CZK",
        [],
        [],
        "2025-01-15",
        "2025-01-15",
        {},
        actualBalances,
      ).balance,
    ).toBe("112.5");
    const corrected = [
      { ...opening, id: "late-entry", amount: "10", date: "2025-01-05" },
    ];
    expect(
      reconciliation(
        [opening, ...corrected],
        {},
        "CZK",
        [],
        [],
        actualBalances,
        "2025-01-10",
      ).difference,
    ).toBe("2.5");
    expect(
      balanceAtDate(
        [opening, ...corrected],
        {},
        "CZK",
        [],
        [],
        "2025-01-15",
        "2025-01-15",
        {},
        actualBalances,
      ).balance,
    ).toBe("112.5");
  });

  it("does not use an actual balance before its date and preserves missing rates", () => {
    const actualBalances = [
      { date: "2025-02-01", amount: "10", currency: "EUR" },
    ];
    expect(
      balanceAtDate(
        [],
        {},
        "CZK",
        [],
        [],
        "2025-01-31",
        "2025-01-31",
        {},
        actualBalances,
      ),
    ).toEqual({ balance: "0", missingCurrencies: [] });
    expect(
      balanceAtDate(
        [],
        {},
        "CZK",
        [],
        [],
        "2025-02-01",
        "2025-02-01",
        {},
        actualBalances,
      ),
    ).toEqual({ balance: null, missingCurrencies: ["EUR"] });
  });

  it("validates and canonicalizes decimal values and rejects invalid dates", () => {
    expect(
      transactionInputSchema.parse({ ...salary, amount: "001.2300" }).amount,
    ).toBe("1.23");
    expect(() =>
      transactionInputSchema.parse({ ...salary, amount: "NaN" }),
    ).toThrow();
    expect(() =>
      transactionInputSchema.parse({ ...salary, date: "2024-02-30" }),
    ).toThrow();
    expect(() =>
      transactionInputSchema.parse({ ...salary, endDate: "2023-12-01" }),
    ).toThrow();
  });

  it("anchors monthly recurrence, respects end dates and skips exceptions", () => {
    const entries = occurrencesThrough(
      { ...salary, endDate: "2024-04-30" },
      "2024-05-31",
      new Set(["2024-03-31"]),
    );
    expect(entries.map((entry) => entry.occurrenceDate)).toEqual([
      "2024-01-31",
      "2024-02-29",
      "2024-04-30",
    ]);
  });

  it("handles leap-year yearly recurrence and a window across years", () => {
    const entries = occurrencesThrough(
      { ...salary, date: "2024-02-29", frequency: "yearly" },
      "2028-02-29",
    );
    expect(entries.map((entry) => entry.occurrenceDate)).toEqual([
      "2024-02-29",
      "2025-02-28",
      "2026-02-28",
      "2027-02-28",
      "2028-02-29",
    ]);
    expect(monthWindow("2025-01-10")).toEqual([
      "2024-10",
      "2024-11",
      "2024-12",
      "2025-01",
      "2025-02",
      "2025-03",
      "2025-04",
      "2025-05",
      "2025-06",
      "2025-07",
      "2025-08",
      "2025-09",
    ]);
  });

  it("supports early years and the end of the calendar range", () => {
    expect(
      occurrencesThrough(
        { ...salary, date: "0096-02-29", frequency: "yearly" },
        "0097-02-28",
      ).map((entry) => entry.occurrenceDate),
    ).toEqual(["0096-02-29", "0097-02-28"]);
    expect(
      occurrencesThrough(
        { ...salary, date: "9999-12-30", frequency: "daily" },
        "9999-12-31",
      ).map((entry) => entry.occurrenceDate),
    ).toEqual(["9999-12-30", "9999-12-31"]);
  });

  it("uses overrides and includes old transactions without floating-point drift", () => {
    const entries: Transaction[] = [
      { ...salary, frequency: null, amount: "0.1" },
      {
        ...salary,
        id: "expense",
        direction: "expense",
        currency: "CZK",
        amount: "0.2",
        frequency: null,
      },
    ];
    const result = forecast(
      entries,
      {},
      "CZK",
      [{ source: "EUR", target: "CZK", rate: "25" }],
      [{ transactionId: "salary", source: "EUR", target: "CZK", rate: "2" }],
      "2025-01-10",
    );
    expect(result).toHaveLength(12);
    expect(result.every((point) => point.balance === "0")).toBe(true);
  });

  it("marks affected months unavailable for missing rates", () => {
    const entry = { ...salary, date: "2025-01-15", frequency: null };
    const result = forecast([entry], {}, "CZK", [], [], "2025-01-10");
    expect(result[2].balance).toBe("0");
    expect(result[3]).toEqual({
      month: "2025-01",
      balance: null,
      missingCurrencies: ["EUR"],
    });
    expect(result[11].balance).toBeNull();
  });

  it("only projects unprocessed future dates, even with an older forecast reference date", () => {
    const template: Transaction = {
      ...salary,
      currency: "CZK",
      amount: "10",
      date: "2025-01-10",
    };
    const recorded: Transaction = {
      ...template,
      id: "recorded",
      date: "2025-02-10",
      frequency: null,
    };
    const today = "2025-01-10";
    expect(balanceOn([template], {}, "CZK", [], [], today).balance).toBe("0");
    const before = forecast([template], {}, "CZK", [], [], today);
    expect(before[2].balance).toBe("0");
    expect(before[3].balance).toBe("0");
    expect(before[4].balance).toBe("10");
    const after = forecast([template, recorded], {}, "CZK", [], [], today, {
      [template.id]: recorded.date,
    });
    expect(after[4].balance).toBe("10");
    expect(after[5].balance).toBe("20");
  });

  it("calculates a chosen past, current, or future date using recorded and planned entries", () => {
    const opening: Transaction = {
      ...salary,
      id: "opening",
      currency: "CZK",
      amount: "100",
      date: "2025-01-01",
      frequency: null,
    };
    const template: Transaction = {
      ...salary,
      currency: "CZK",
      amount: "10",
      date: "2025-01-15",
    };
    const recorded: Transaction = {
      ...template,
      id: "recorded",
      date: "2025-01-15",
      frequency: null,
    };
    const entries = [opening, template, recorded];
    const calculate = (date: string) =>
      balanceAtDate(
        entries,
        { salary: ["2025-03-15"] },
        "CZK",
        [],
        [],
        date,
        "2025-01-15",
      );
    expect(calculate("2025-01-14").balance).toBe("100");
    expect(calculate("2025-01-15").balance).toBe("110");
    expect(calculate("2025-02-14").balance).toBe("110");
    expect(calculate("2025-02-15").balance).toBe("120");
    expect(calculate("2025-03-31").balance).toBe("120");
    expect(calculate("2026-02-15").balance).toBe("230");
  });

  it.each(["daily", "weekly", "monthly", "yearly"] as const)(
    "matches generated %s occurrences, including leap days and excluded dates",
    (frequency) => {
      const template: Transaction = {
        ...salary,
        currency: "CZK",
        amount: "0.1",
        date: "2024-02-29",
        frequency,
        endDate: "2027-02-28",
      };
      const today = "2025-02-20";
      const through = "2026-12-31";
      const exceptions = ["2025-03-29", "2026-02-28"];
      const cutoff = "2025-02-28";
      const expected = occurrencesThrough(
        template,
        through,
        new Set(exceptions),
      ).filter((entry) => entry.occurrenceDate > cutoff).length;
      const result = balanceAtDate(
        [template],
        { salary: exceptions },
        "CZK",
        [],
        [],
        through,
        today,
        { salary: cutoff },
      );
      expect(result.balance).toBe((expected / 10).toString());
    },
  );

  it("handles far-future daily projections and reports missing conversion rates", () => {
    const template: Transaction = {
      ...salary,
      currency: "EUR",
      amount: "1",
      date: "2025-01-01",
      frequency: "daily",
    };
    const today = "2025-01-01";
    expect(
      balanceAtDate([template], {}, "CZK", [], [], today, today).balance,
    ).toBe("0");
    expect(
      balanceAtDate([template], {}, "CZK", [], [], "9999-12-31", today),
    ).toEqual({ balance: null, missingCurrencies: ["EUR"] });
    const count =
      (Date.parse("9999-12-31T00:00:00Z") -
        Date.parse("2025-01-01T00:00:00Z")) /
      86_400_000;
    expect(
      balanceAtDate(
        [template],
        {},
        "CZK",
        [{ source: "EUR", target: "CZK", rate: "2" }],
        [],
        "9999-12-31",
        today,
      ).balance,
    ).toBe(String(count * 2));
    expect(() =>
      balanceAtDate([], {}, "CZK", [], [], "not-a-date", today),
    ).toThrow();
  });
});
