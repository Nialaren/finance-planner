import type { Transaction } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import { money } from "../format";
import { useOpenTransaction } from "../transactionDialogContext";
import ManageOccurrences from "./ManageOccurrences";

type Props = BudgetViewProps & { transaction: Transaction };

const ScheduledTransactionRow: React.FC<Props> = ({
  transaction,
  data,
  action,
  pending,
}) => {
  const openTransaction = useOpenTransaction();
  const { id, name, direction, frequency, date, endDate, amount, currency } =
    transaction;

  async function remove() {
    if (
      window.confirm(
        `Delete the "${name}" schedule? Posted transactions will remain.`,
      )
    ) {
      await action(`/api/transactions/${id}`, "DELETE");
    }
  }

  return (
    <article className="scheduled-transaction">
      <div>
        <h3>{name}</h3>
        <p className="muted">
          Repeats {frequency} from {date}
          {endDate && ` until ${endDate}`}
        </p>
        <ManageOccurrences
          transaction={transaction}
          data={data}
          action={action}
          pending={pending}
        />
      </div>
      <div className="scheduled-transaction-actions">
        <strong data-direction={direction}>
          {direction === "income" ? "+" : "−"}
          {money(amount, currency)}
        </strong>
        <button
          className="text-button danger"
          type="button"
          onClick={remove}
          disabled={pending}
        >
          Delete schedule
        </button>
        <button
          className="text-button edit-link"
          type="button"
          onClick={() => openTransaction(id)}
          disabled={pending}
          aria-haspopup="dialog"
        >
          View / edit
        </button>
      </div>
    </article>
  );
};

export default ScheduledTransactionRow;
