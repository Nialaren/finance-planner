import type { Transaction } from "../../src/domain/transactions";

export const dashboardSampleTransactions: Transaction[] = [
  {
    id: "opening-balance",
    name: "Opening balance",
    direction: "income",
    amount: "5000",
    currency: "CZK",
    date: "2026-12-17",
    frequency: null,
    endDate: null,
  },
  {
    id: "weekly-groceries",
    name: "Weekly groceries",
    direction: "expense",
    amount: "650",
    currency: "CZK",
    date: "2026-12-20",
    frequency: "weekly",
    endDate: "2027-03-17",
  },
  {
    id: "monthly-salary",
    name: "Monthly salary",
    direction: "income",
    amount: "3200",
    currency: "CZK",
    date: "2026-12-24",
    frequency: "monthly",
    endDate: "2027-03-17",
  },
  {
    id: "monthly-rent",
    name: "Monthly rent",
    direction: "expense",
    amount: "1400",
    currency: "CZK",
    date: "2026-12-30",
    frequency: "monthly",
    endDate: "2027-03-17",
  },
];
