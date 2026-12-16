import { useState, type FormEvent } from "react";
import type { Transaction } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";

type Props = BudgetViewProps & { transaction: Transaction };

const ManageOccurrences: React.FC<Props> = ({
  transaction,
  data,
  action,
  pending,
}) => {
  const [skipDate, setSkipDate] = useState("");
  const dates = data.occurrences[transaction.id] ?? [];
  const skipped = (data.exceptions[transaction.id] ?? []).filter(
    (date) => date > data.today,
  );

  async function skipOccurrence(date: string) {
    if (
      !window.confirm(
        `Skip the ${date} scheduled payment for "${transaction.name}"?`,
      )
    )
      return false;
    return action(`/api/transactions/${transaction.id}/skip`, "POST", { date });
  }
  async function skip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await skipOccurrence(skipDate)) setSkipDate("");
  }

  return (
    <details className="transaction-details">
      <summary>Manage scheduled payments</summary>
      <details className="occurrence-details">
        <summary>Upcoming payments in forecast window ({dates.length})</summary>
        <ul className="occurrence-list">
          {dates.map((date) => (
            <li key={date}>
              <span>{date}</span>
              <button
                className="text-button danger"
                type="button"
                disabled={pending}
                onClick={() => void skipOccurrence(date)}
              >
                Skip payment
              </button>
            </li>
          ))}
        </ul>
      </details>
      <form className="inline-form" onSubmit={skip}>
        <label>
          Scheduled date
          <input
            type="date"
            required
            value={skipDate}
            onChange={(event) => setSkipDate(event.target.value)}
          />
        </label>
        <button
          className="button secondary"
          disabled={pending || skipDate <= data.today}
        >
          Skip payment
        </button>
      </form>
      {skipped.length > 0 && (
        <p className="muted small">
          Skipped dates: {skipped.sort().join(", ")}
        </p>
      )}
    </details>
  );
};

export default ManageOccurrences;
