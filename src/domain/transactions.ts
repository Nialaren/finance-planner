import Decimal from "decimal.js";
import { z } from "zod";

Decimal.set({ precision: 100, rounding: Decimal.ROUND_HALF_UP });

export const currencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "Use a three-letter uppercase currency code");

export const dateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
  );
}, "Use a valid YYYY-MM-DD date");

export const monthSchema = z
  .string()
  .refine(
    (value) => dateSchema.safeParse(`${value}-01`).success,
    "Use a valid YYYY-MM month",
  );

export const decimalSchema = z
  .string()
  .regex(
    /^\d{1,18}(?:\.\d{1,12})?$/,
    "Use up to 18 digits and 12 decimal places",
  )
  .refine(
    (value) =>
      /^\d{1,18}(?:\.\d{1,12})?$/.test(value) && new Decimal(value).gt(0),
    "Must be greater than zero",
  )
  .transform((value) => new Decimal(value).toFixed());

export const signedDecimalSchema = z
  .string()
  .regex(
    /^-?\d{1,18}(?:\.\d{1,12})?$/,
    "Use a signed value with up to 18 digits and 12 decimal places",
  )
  .transform((value) => new Decimal(value).toFixed());

export const transactionInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    direction: z.enum(["income", "expense"]),
    amount: decimalSchema,
    currency: currencySchema,
    date: dateSchema,
    frequency: z.enum(["daily", "weekly", "monthly", "yearly"]).nullable(),
    endDate: dateSchema.nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.endDate && (!value.frequency || value.endDate < value.date)) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message:
          "End date requires a recurrence and must not precede the start date",
      });
    }
  });

export type TransactionInput = z.infer<typeof transactionInputSchema>;
export type Transaction = TransactionInput & { id: string };
export type Frequency = NonNullable<Transaction["frequency"]>;
export type ExchangeRate = { source: string; target: string; rate: string };
export type RateOverride = ExchangeRate & { transactionId: string };
export type Occurrence = Transaction & { occurrenceDate: string };
export const actualBalanceInputSchema = z.object({
  date: dateSchema,
  amount: signedDecimalSchema,
  currency: currencySchema,
});
export type ActualBalanceInput = z.infer<typeof actualBalanceInputSchema>;
export type ActualBalance = ActualBalanceInput;

function dateAtMonth(start: string, months: number): string {
  const [year, month, day] = start.split("-").map(Number);
  const target = new Date(0);
  target.setUTCFullYear(year, month - 1 + months, 1);
  target.setUTCHours(0, 0, 0, 0);
  if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999) {
    throw new Error("Date outside the supported range");
  }
  const last = new Date(target);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const lastDay = last.getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

function addDays(start: string, days: number): string {
  const date = new Date(`${start}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function occurrencesThrough(
  transaction: Transaction,
  through: string,
  exceptions: Set<string> = new Set(),
  after: string | null = null,
): Occurrence[] {
  dateSchema.parse(through);
  const result: Occurrence[] = [];
  const until =
    transaction.endDate && transaction.endDate < through
      ? transaction.endDate
      : through;
  if (transaction.date > until || (after && after >= until)) return result;
  const [startYear, startMonth] = transaction.date.split("-").map(Number);
  const [endYear, endMonth] = until.split("-").map(Number);
  const months = (endYear - startYear) * 12 + endMonth - startMonth;
  const days =
    (Date.parse(`${until}T00:00:00Z`) -
      Date.parse(`${transaction.date}T00:00:00Z`)) /
    86_400_000;
  const first =
    transaction.frequency && after ? countThrough(transaction, after) : 0;
  for (let index = first; ; index++) {
    let date: string;
    switch (transaction.frequency) {
      case "daily":
        if (index > days) return result;
        date = addDays(transaction.date, index);
        break;
      case "weekly":
        if (index * 7 > days) return result;
        date = addDays(transaction.date, index * 7);
        break;
      case "monthly":
        if (index > months) return result;
        date = dateAtMonth(transaction.date, index);
        break;
      case "yearly":
        if (index * 12 > months) return result;
        date = dateAtMonth(transaction.date, index * 12);
        break;
      default:
        date = transaction.date;
    }
    if (date > until) break;
    if ((!after || date > after) && !exceptions.has(date))
      result.push({ ...transaction, occurrenceDate: date });
    if (!transaction.frequency) break;
  }
  return result;
}

export function convert(
  occurrence: Occurrence,
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
): Decimal | null {
  let rate = "1";
  if (occurrence.currency !== base) {
    const match =
      overrides.find(
        (item) =>
          item.transactionId === occurrence.id &&
          item.source === occurrence.currency &&
          item.target === base,
      ) ??
      rates.find(
        (item) => item.source === occurrence.currency && item.target === base,
      );
    if (!match) return null;
    rate = match.rate;
  }
  const amount = new Decimal(occurrence.amount).mul(rate);
  return occurrence.direction === "expense" ? amount.negated() : amount;
}

export function convertAmount(
  amount: string,
  currency: string,
  base: string,
  rates: ExchangeRate[],
): Decimal | null {
  if (currency === base) return new Decimal(amount);
  const rate = rates.find(
    (item) => item.source === currency && item.target === base,
  );
  return rate ? new Decimal(amount).mul(rate.rate) : null;
}

export function monthWindow(today: string): string[] {
  dateSchema.parse(today);
  const first = `${today.slice(0, 7)}-01`;
  return Array.from({ length: 12 }, (_, index) =>
    dateAtMonth(first, index - 3).slice(0, 7),
  );
}

export function monthEnd(month: string): string {
  const end = new Date(`${monthSchema.parse(month)}-01T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return end.toISOString().slice(0, 10);
}

export function nextMonth(month: string): string {
  return dateAtMonth(`${monthSchema.parse(month)}-01`, 1).slice(0, 7);
}

export type ForecastPoint = {
  month: string;
  balance: string | null;
  missingCurrencies: string[];
};

function sumEntries(
  entries: Occurrence[],
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
): { balance: string | null; missingCurrencies: string[] } {
  let total = new Decimal(0);
  const missing = new Set<string>();
  for (const entry of entries) {
    const converted = convert(entry, base, rates, overrides);
    if (converted === null) missing.add(entry.currency);
    else total = total.plus(converted);
  }
  return {
    balance: missing.size ? null : total.toFixed(),
    missingCurrencies: [...missing].sort(),
  };
}

function latestActualBalance(
  actualBalances: ActualBalance[],
  through: string,
): ActualBalance | null {
  return (
    actualBalances
      .filter((entry) => entry.date <= through)
      .sort((left, right) => right.date.localeCompare(left.date))[0] ?? null
  );
}

export type Reconciliation = {
  actualBalance: ActualBalance | null;
  difference: string | null;
  missingCurrencies: string[];
};

export function reconciliation(
  transactions: Transaction[],
  exceptions: Record<string, string[]>,
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
  actualBalances: ActualBalance[],
  through = "9999-12-31",
): Reconciliation {
  const actualBalance = latestActualBalance(actualBalances, through);
  if (!actualBalance) {
    return {
      actualBalance: null,
      difference: null,
      missingCurrencies: [],
    };
  }
  const expected = balanceOn(
    transactions,
    exceptions,
    base,
    rates,
    overrides,
    actualBalance.date,
  );
  const observed = convertAmount(
    actualBalance.amount,
    actualBalance.currency,
    base,
    rates,
  );
  const missingCurrencies = new Set(expected.missingCurrencies);
  if (observed === null) missingCurrencies.add(actualBalance.currency);
  if (expected.balance === null || observed === null) {
    return {
      actualBalance,
      difference: null,
      missingCurrencies: [...missingCurrencies].sort(),
    };
  }
  return {
    actualBalance,
    difference: observed.minus(expected.balance).toFixed(),
    missingCurrencies: [],
  };
}

function reconcileResult(
  result: { balance: string | null; missingCurrencies: string[] },
  transactions: Transaction[],
  exceptions: Record<string, string[]>,
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
  actualBalances: ActualBalance[],
  date: string,
): { balance: string | null; missingCurrencies: string[] } {
  const adjustment = reconciliation(
    transactions,
    exceptions,
    base,
    rates,
    overrides,
    actualBalances,
    date,
  );
  if (!adjustment.actualBalance) return result;
  if (result.balance === null || adjustment.difference === null) {
    return {
      balance: null,
      missingCurrencies: [
        ...new Set([
          ...result.missingCurrencies,
          ...adjustment.missingCurrencies,
        ]),
      ].sort(),
    };
  }
  return {
    balance: new Decimal(result.balance).plus(adjustment.difference).toFixed(),
    missingCurrencies: [],
  };
}

export function projectionCutoff(
  transactionId: string,
  today: string,
  scheduleProgress: Record<string, string>,
): string {
  const processed = scheduleProgress[transactionId];
  return processed > today ? processed : today;
}

function projectedEntries(
  transactions: Transaction[],
  exceptions: Record<string, string[]>,
  through: string,
  today: string,
  scheduleProgress: Record<string, string>,
  after: string | null = null,
): Occurrence[] {
  return transactions.flatMap((transaction) => {
    const cutoff = transaction.frequency
      ? projectionCutoff(transaction.id, today, scheduleProgress)
      : null;
    return occurrencesThrough(
      transaction,
      through,
      new Set(exceptions[transaction.id] ?? []),
      cutoff && (!after || cutoff > after) ? cutoff : after,
    );
  });
}

export function monthlyActivity(
  transactions: Transaction[],
  exceptions: Record<string, string[]>,
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
  month: string,
  today: string,
  scheduleProgress: Record<string, string> = {},
) {
  const endDate = monthEnd(month);
  const entries = projectedEntries(
    transactions,
    exceptions,
    endDate,
    today,
    scheduleProgress,
    addDays(`${month}-01`, -1),
  );
  const income = sumEntries(
    entries.filter((entry) => entry.direction === "income"),
    base,
    rates,
    overrides,
  );
  const expenses = sumEntries(
    entries.filter((entry) => entry.direction === "expense"),
    base,
    rates,
    overrides,
  );
  if (expenses.balance !== null) {
    expenses.balance = new Decimal(expenses.balance).abs().toFixed();
  }
  return { entries, income, expenses, endDate };
}

function countThrough(transaction: Transaction, through: string): number {
  if (through < transaction.date) return 0;
  const days =
    (Date.parse(`${through}T00:00:00Z`) -
      Date.parse(`${transaction.date}T00:00:00Z`)) /
    86_400_000;
  if (transaction.frequency === "daily" || transaction.frequency === "weekly") {
    return Math.floor(days / (transaction.frequency === "weekly" ? 7 : 1)) + 1;
  }
  const [startYear, startMonth] = transaction.date.split("-").map(Number);
  const [endYear, endMonth] = through.split("-").map(Number);
  const months = (endYear - startYear) * 12 + endMonth - startMonth;
  const step = transaction.frequency === "yearly" ? 12 : 1;
  let index = Math.floor(months / step);
  if (dateAtMonth(transaction.date, index * step) > through) index--;
  return Math.max(0, index + 1);
}

export function isScheduledOn(transaction: Transaction, date: string): boolean {
  if (
    date < transaction.date ||
    (transaction.endDate && date > transaction.endDate)
  )
    return false;
  if (date === transaction.date) return true;
  return (
    countThrough(transaction, date) >
    countThrough(transaction, addDays(date, -1))
  );
}

export function balanceOn(
  transactions: Transaction[],
  exceptions: Record<string, string[]>,
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
  date: string,
): { balance: string | null; missingCurrencies: string[] } {
  dateSchema.parse(date);
  return sumEntries(
    transactions
      .filter((transaction) => !transaction.frequency)
      .flatMap((transaction) =>
        occurrencesThrough(
          transaction,
          date,
          new Set(exceptions[transaction.id] ?? []),
        ),
      ),
    base,
    rates,
    overrides,
  );
}

export function balanceAtDate(
  transactions: Transaction[],
  exceptions: Record<string, string[]>,
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
  date: string,
  today: string,
  scheduleProgress: Record<string, string> = {},
  actualBalances: ActualBalance[] = [],
): { balance: string | null; missingCurrencies: string[] } {
  dateSchema.parse(date);
  dateSchema.parse(today);
  if (date <= today) {
    return reconcileResult(
      balanceOn(transactions, exceptions, base, rates, overrides, date),
      transactions,
      exceptions,
      base,
      rates,
      overrides,
      actualBalances,
      date,
    );
  }
  let total = new Decimal(0);
  const missing = new Set<string>();
  for (const transaction of transactions) {
    let count: number;
    if (!transaction.frequency) {
      count =
        transaction.date <= date &&
        !exceptions[transaction.id]?.includes(transaction.date)
          ? 1
          : 0;
    } else {
      const end =
        transaction.endDate && transaction.endDate < date
          ? transaction.endDate
          : date;
      const cutoff = projectionCutoff(transaction.id, today, scheduleProgress);
      if (end <= cutoff || end < transaction.date) continue;
      count =
        countThrough(transaction, end) - countThrough(transaction, cutoff);
      const excluded = new Set(exceptions[transaction.id] ?? []);
      for (const excludedDate of excluded) {
        if (
          excludedDate > cutoff &&
          excludedDate <= end &&
          isScheduledOn(transaction, excludedDate)
        )
          count--;
      }
    }
    if (!count) continue;
    const converted = convert(
      { ...transaction, occurrenceDate: date },
      base,
      rates,
      overrides,
    );
    if (converted === null) missing.add(transaction.currency);
    else total = total.plus(converted.mul(count));
  }
  return reconcileResult(
    {
      balance: missing.size ? null : total.toFixed(),
      missingCurrencies: [...missing].sort(),
    },
    transactions,
    exceptions,
    base,
    rates,
    overrides,
    actualBalances,
    date,
  );
}

export function forecast(
  transactions: Transaction[],
  exceptions: Record<string, string[]>,
  base: string,
  rates: ExchangeRate[],
  overrides: RateOverride[],
  today: string,
  scheduleProgress: Record<string, string> = {},
  actualBalances: ActualBalance[] = [],
): ForecastPoint[] {
  const months = monthWindow(today);
  const lastMonth = months.at(-1)!;
  const through = monthEnd(lastMonth);
  const entries = projectedEntries(
    transactions,
    exceptions,
    through,
    today,
    scheduleProgress,
  );
  return months.map((month) => {
    const end = monthEnd(month);
    return {
      month,
      ...reconcileResult(
        sumEntries(
          entries.filter((entry) => entry.occurrenceDate <= end),
          base,
          rates,
          overrides,
        ),
        transactions,
        exceptions,
        base,
        rates,
        overrides,
        actualBalances,
        end,
      ),
    };
  });
}
