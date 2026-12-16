import type {
  ActualBalance,
  ActualBalanceInput,
  ExchangeRate,
  RateOverride,
  Transaction,
  TransactionInput,
} from "../domain/transactions";

export interface BudgetRepository {
  addTransaction(input: TransactionInput): Promise<Transaction>;
  listTransactions(): Promise<Transaction[]>;
  updateTransaction(
    id: string,
    input: TransactionInput,
  ): Promise<Transaction | null>;
  deleteTransaction(id: string): Promise<boolean>;
  skipOccurrence(id: string, date: string, today: string): Promise<void>;
  postScheduledTransactions(today: string): Promise<void>;
  listScheduleProgress(): Promise<Record<string, string>>;
  listExceptions(): Promise<Record<string, string[]>>;
  listActualBalances(): Promise<ActualBalance[]>;
  setActualBalance(input: ActualBalanceInput): Promise<ActualBalance>;
  deleteActualBalance(date: string): Promise<boolean>;
  getBaseCurrency(): Promise<string>;
  setBaseCurrency(currency: string): Promise<void>;
  getDashboardBalanceDate(): Promise<string | null>;
  setDashboardBalanceDate(date: string | null): Promise<void>;
  listRates(): Promise<ExchangeRate[]>;
  setRate(rate: ExchangeRate): Promise<void>;
  listOverrides(): Promise<RateOverride[]>;
  setOverride(rate: RateOverride): Promise<void>;
  deleteOverride(
    transactionId: string,
    source: string,
    target: string,
  ): Promise<void>;
  close(): Promise<void>;
}
