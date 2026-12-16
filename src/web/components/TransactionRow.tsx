import type { Transaction } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import { money } from "../format";
import { useOpenTransaction } from "../transactionDialogContext";

type Props = BudgetViewProps & {
  transaction: Transaction;
  occurrenceDate?: string;
};

const TransactionRow: React.FC<Props> = ({
  transaction,
  occurrenceDate,
  data,
  action,
  pending,
}) => {
  const openTransaction = useOpenTransaction();
  const date = occurrenceDate ?? transaction.date;
  const future = date > data.today;
  const income = transaction.direction === "income";
  const amount = `${income ? "+" : "−"}${money(
    transaction.amount,
    transaction.currency,
    transaction.currency !== data.baseCurrency,
  )}`;
  const url = `/api/transactions/${transaction.id}`;
  const detailLabel = occurrenceDate ? "View template" : "View / edit";

  async function remove() {
    if (window.confirm(`Delete "${transaction.name}"?`))
      await action(url, "DELETE");
  }

  return (
    <article className="transaction" data-future-payment={future || undefined}>
      <div
        className="transaction-icon"
        data-direction={transaction.direction}
        aria-hidden="true"
      >
        {income ? "↙" : "↗"}
      </div>
      <h3 className="transaction-name" title={transaction.name}>
        {transaction.name}
      </h3>
      <strong
        className="transaction-amount"
        data-direction={transaction.direction}
        title={amount}
      >
        {amount}
      </strong>
      <div className="transaction-actions">
        <button
          className="transaction-action"
          type="button"
          onClick={() => openTransaction(transaction.id)}
          disabled={pending}
          aria-haspopup="dialog"
          aria-label={detailLabel}
          title={detailLabel}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {occurrenceDate ? (
              <>
                <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
                <circle cx="12" cy="12" r="2.5" />
              </>
            ) : (
              <path d="m4 20 4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20Zm11-13.5 3 3" />
            )}
          </svg>
        </button>
        {!occurrenceDate && (
          <button
            className="transaction-action danger"
            type="button"
            onClick={remove}
            disabled={pending}
            aria-label="Delete"
            title="Delete"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7" />
            </svg>
          </button>
        )}
      </div>
    </article>
  );
};

export default TransactionRow;
