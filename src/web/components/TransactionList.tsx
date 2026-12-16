import { Fragment } from "react";
import type { Occurrence } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import TransactionRow from "./TransactionRow";

type Props = BudgetViewProps & {
  entries: Occurrence[];
  description: string;
  emptyMessage: string;
};

const TransactionList: React.FC<Props> = ({
  entries,
  description,
  emptyMessage,
  data,
  action,
  pending,
}) => {
  const ordered = [...entries].sort((a, b) =>
    a.occurrenceDate.localeCompare(b.occurrenceDate),
  );
  return (
    <section className="card" id="transactions">
      <div className="section-heading">
        <div>
          <h2>Transactions</h2>
          <p className="muted">{description}</p>
        </div>
        <span className="period-pill">{entries.length} total</span>
      </div>
      {entries.length > 0 && (
        <div className="transaction-list">
          {ordered.map((entry, index) => {
            const date = entry.occurrenceDate;
            return (
              <Fragment
                key={entry.frequency ? `${entry.id}:${date}` : entry.id}
              >
                {date !== ordered[index - 1]?.occurrenceDate && (
                  <h3 className="transaction-date">
                    <span>
                      <time dateTime={date}>{date}</time>
                      {date === data.today && " · Today"}
                      {date > data.today && " · Planned"}
                    </span>
                  </h3>
                )}
                <TransactionRow
                  transaction={entry}
                  occurrenceDate={entry.frequency ? date : undefined}
                  data={data}
                  action={action}
                  pending={pending}
                />
              </Fragment>
            );
          })}
        </div>
      )}
      {entries.length === 0 && (
        <div className="empty">
          <span className="empty-icon">↗</span>
          <h3>{emptyMessage}</h3>
        </div>
      )}
    </section>
  );
};

export default TransactionList;
