import {
  balanceAtDate,
  forecast,
  monthEnd,
  monthlyActivity,
  occurrencesThrough,
  projectionCutoff,
  reconciliation,
} from "../domain/transactions";
import type { BudgetRepository } from "./repository";

export async function budgetSnapshot(
  repository: BudgetRepository,
  today: string,
) {
  await repository.postScheduledTransactions(today);
  const transactions = await repository.listTransactions();
  const exceptions = await repository.listExceptions();
  const baseCurrency = await repository.getBaseCurrency();
  const dashboardBalanceDate = await repository.getDashboardBalanceDate();
  const rates = await repository.listRates();
  const overrides = await repository.listOverrides();
  const scheduleProgress = await repository.listScheduleProgress();
  const actualBalances = await repository.listActualBalances();
  const projection = forecast(
    transactions,
    exceptions,
    baseCurrency,
    rates,
    overrides,
    today,
    scheduleProgress,
    actualBalances,
  );
  const lastDay = monthEnd(projection[11].month);
  const occurrences = Object.fromEntries(
    transactions
      .filter((transaction) => transaction.frequency)
      .map((transaction) => [
        transaction.id,
        occurrencesThrough(
          transaction,
          lastDay,
          new Set(exceptions[transaction.id] ?? []),
          projectionCutoff(transaction.id, today, scheduleProgress),
        ).map((entry) => entry.occurrenceDate),
      ]),
  );
  return {
    today,
    transactions,
    exceptions,
    baseCurrency,
    dashboardBalanceDate,
    rates,
    overrides,
    scheduleProgress,
    actualBalances,
    reconciliation: reconciliation(
      transactions,
      exceptions,
      baseCurrency,
      rates,
      overrides,
      actualBalances,
      today,
    ),
    occurrences,
    actual: balanceAtDate(
      transactions,
      exceptions,
      baseCurrency,
      rates,
      overrides,
      today,
      today,
      scheduleProgress,
      actualBalances,
    ),
    forecast: projection,
  };
}

export type BudgetSnapshot = Awaited<ReturnType<typeof budgetSnapshot>>;

export function monthlyBudget(snapshot: BudgetSnapshot, month: string) {
  const {
    transactions,
    exceptions,
    baseCurrency,
    rates,
    overrides,
    today,
    scheduleProgress,
    actualBalances,
  } = snapshot;
  const activity = monthlyActivity(
    transactions,
    exceptions,
    baseCurrency,
    rates,
    overrides,
    month,
    today,
    scheduleProgress,
  );
  return {
    ...activity,
    closing: balanceAtDate(
      transactions,
      exceptions,
      baseCurrency,
      rates,
      overrides,
      activity.endDate,
      today,
      scheduleProgress,
      actualBalances,
    ),
  };
}
