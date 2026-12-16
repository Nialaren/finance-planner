import type { BudgetViewProps } from "../budgetApi";
import DetailPage from "../components/DetailPage";
import ScheduledTransactionRow from "../components/ScheduledTransactionRow";

const ScheduledTransactionsPage: React.FC<BudgetViewProps> = ({
  data,
  action,
  pending,
}) => {
  const templates = data.transactions.filter(
    (transaction) => transaction.frequency,
  );
  return (
    <DetailPage backTo="dashboard">
      <section className="card">
        <div className="section-heading">
          <div>
            <h1 className="detail-title">Scheduled transactions</h1>
            <p className="muted">Manage repeating income and expenses.</p>
          </div>
          <a className="button primary" href="/transactions/new?scheduled=1">
            + Add scheduled transaction
          </a>
        </div>
        {templates.length ? (
          <div className="scheduled-transaction-list">
            {templates.map((transaction) => (
              <ScheduledTransactionRow
                key={transaction.id}
                transaction={transaction}
                data={data}
                action={action}
                pending={pending}
              />
            ))}
          </div>
        ) : (
          <p className="empty muted">No scheduled transactions yet.</p>
        )}
      </section>
    </DetailPage>
  );
};

export default ScheduledTransactionsPage;
