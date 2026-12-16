import type { BudgetViewProps } from "../budgetApi";
import DetailPage from "../components/DetailPage";
import MonthNavigation from "../components/MonthNavigation";
import TransactionList from "../components/TransactionList";

const TransactionsPage: React.FC<BudgetViewProps> = (props) => {
  const { data } = props;
  const entries = data.transactions.flatMap((transaction) => {
    const dates = transaction.frequency
      ? (data.occurrences[transaction.id] ?? [])
      : [transaction.date];
    return dates.map((occurrenceDate) => ({ ...transaction, occurrenceDate }));
  });

  return (
    <DetailPage backTo="dashboard">
      <h1 className="detail-title">All transactions</h1>
      <MonthNavigation today={data.today} />
      <TransactionList
        {...props}
        entries={entries}
        description="Recorded transactions and upcoming scheduled payments within the forecast window."
        emptyMessage="No transactions yet."
      />
    </DetailPage>
  );
};

export default TransactionsPage;
