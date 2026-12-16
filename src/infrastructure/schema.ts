import type { Transaction } from "../domain/transactions";

export interface DatabaseSchema {
  schema_migrations: { version: number };
  transactions: {
    id: string;
    name: string;
    direction: "income" | "expense";
    amount: string;
    currency: string;
    date: string;
    frequency: Transaction["frequency"];
    endDate: string | null;
  };
  exceptions: { transactionId: string; date: string };
  actual_balances: { date: string; amount: string; currency: string };
  schedule_progress: { templateId: string; throughDate: string | null };
  settings: { key: string; value: string };
  rates: { source: string; target: string; rate: string };
  overrides: {
    transactionId: string;
    source: string;
    target: string;
    rate: string;
  };
}
