import { useState, type FormEvent } from "react";
import type { Transaction } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import { transactionFormData } from "../transactionFormData";
import ManageOccurrences from "./ManageOccurrences";
import TransactionFields from "./TransactionFields";
import TransactionOverrides from "./TransactionOverrides";

type Props = BudgetViewProps & { transaction: Transaction; titleId?: string };

const TransactionDetails: React.FC<Props> = ({
  transaction,
  titleId,
  data,
  action,
  pending,
}) => {
  const [editing, setEditing] = useState(false);
  const [formKey, setFormKey] = useState(0);
  let title = "TRANSACTION";
  let description = "Review the details or unlock them to make changes.";
  if (transaction.frequency) {
    title = "SCHEDULED TRANSACTION";
    description =
      "Payments post automatically as separate transactions when they come due.";
  }

  function lockEditing() {
    setEditing(false);
    setFormKey((key) => key + 1);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      await action(
        `/api/transactions/${transaction.id}`,
        "PUT",
        transactionFormData(event.currentTarget),
      )
    )
      lockEditing();
  }

  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">{title}</p>
          <h1 className="detail-title" id={titleId}>
            {transaction.name}
          </h1>
          <p className="muted">{description}</p>
        </div>
        {!editing && (
          <button
            className="button secondary"
            onClick={() => setEditing(true)}
            disabled={pending}
          >
            Unlock editing
          </button>
        )}
      </div>
      <form onSubmit={save} key={formKey}>
        <fieldset
          className="form-grid edit-fields"
          disabled={!editing || pending}
        >
          <TransactionFields transaction={transaction} />
        </fieldset>
        {editing && (
          <div className="edit-actions">
            <button className="button primary" disabled={pending}>
              Save changes
            </button>
            <button
              className="button secondary"
              type="button"
              disabled={pending}
              onClick={lockEditing}
            >
              Cancel
            </button>
          </div>
        )}
      </form>
      <TransactionOverrides
        transaction={transaction}
        editing={editing}
        data={data}
        action={action}
        pending={pending}
      />
      {transaction.frequency && (
        <ManageOccurrences
          transaction={transaction}
          data={data}
          action={action}
          pending={pending}
        />
      )}
    </>
  );
};

export default TransactionDetails;
