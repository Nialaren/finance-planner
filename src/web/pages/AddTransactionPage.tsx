import { useState, type FormEvent } from "react";
import type { BudgetViewProps } from "../budgetApi";
import DetailPage from "../components/DetailPage";
import TransactionFields from "../components/TransactionFields";
import { transactionFormData } from "../transactionFormData";

type Props = BudgetViewProps & { fromScheduled: boolean };

const AddTransactionPage: React.FC<Props> = ({
  data,
  action,
  pending,
  fromScheduled,
}) => {
  const defaultFrequency = fromScheduled ? "monthly" : "";
  const [frequency, setFrequency] = useState(defaultFrequency);
  const [added, setAdded] = useState<"recurring" | "one-time" | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdded(null);
    const form = event.currentTarget;
    if (await action("/api/transactions", "POST", transactionFormData(form))) {
      form.reset();
      setFrequency(defaultFrequency);
      setAdded(frequency ? "recurring" : "one-time");
    }
  }

  return (
    <DetailPage backTo={fromScheduled ? "scheduled" : "transactions"}>
      <section className="card form-card">
        <h1 className="detail-title">Add a transaction</h1>
        <p className="muted">Record income, expenses, or an opening balance.</p>
        {added && (
          <div className="notice" role="status">
            Transaction added.{" "}
            {added === "recurring" ? (
              <a href="/transactions/scheduled">View scheduled transactions</a>
            ) : (
              <a href="/transactions">View transactions</a>
            )}
          </div>
        )}
        <form className="form-grid" onSubmit={submit}>
          <TransactionFields
            defaults={{ currency: data.baseCurrency, date: data.today }}
            repeat={{ value: frequency, onChange: setFrequency }}
          />
          <div className="edit-actions span-two">
            <button className="button primary" disabled={pending}>
              Add transaction
            </button>
            <a
              className="button secondary"
              href={fromScheduled ? "/transactions/scheduled" : "/transactions"}
            >
              Cancel
            </a>
          </div>
        </form>
      </section>
    </DetailPage>
  );
};

export default AddTransactionPage;
