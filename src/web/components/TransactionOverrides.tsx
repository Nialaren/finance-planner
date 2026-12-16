import type { FormEvent } from "react";
import type { Transaction } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import CurrencyField from "./CurrencyField";

type Props = BudgetViewProps & {
  transaction: Transaction;
  editing: boolean;
};

const TransactionOverrides: React.FC<Props> = ({
  transaction,
  editing,
  data,
  action,
  pending,
}) => {
  const overrides = data.overrides.filter(
    (rate) => rate.transactionId === transaction.id,
  );
  const url = `/api/transactions/${transaction.id}/override`;

  async function setOverride(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    if (
      await action(url, "PUT", {
        target: String(values.get("target")).toUpperCase(),
        rate: values.get("rate"),
      })
    )
      form.reset();
  }

  return (
    <>
      <div className="divider" />
      <h2>Transaction exchange rates</h2>
      <p className="muted">
        Overrides apply to this{" "}
        {transaction.frequency ? "template" : "transaction"}; global rates
        otherwise apply.
      </p>
      {editing && (
        <p className="muted small">
          Save any transaction field changes first. Override changes are saved
          immediately.
        </p>
      )}
      {overrides.length === 0 && <p className="muted small">No overrides.</p>}
      {overrides.map((rate) => (
        <p className="muted small" key={rate.target}>
          {rate.source} → {rate.target}: {rate.rate}{" "}
          {editing && (
            <button
              className="text-button danger"
              type="button"
              disabled={pending}
              onClick={() =>
                void action(url, "DELETE", { target: rate.target })
              }
            >
              Remove
            </button>
          )}
        </p>
      ))}
      {editing && (
        <form className="inline-form" onSubmit={setOverride}>
          <CurrencyField
            label="Target currency"
            name="target"
            defaultValue={data.baseCurrency}
          />
          <label>
            Rate
            <input
              name="rate"
              inputMode="decimal"
              placeholder="e.g. 25"
              required
            />
          </label>
          <button className="button secondary" disabled={pending}>
            Save override
          </button>
        </form>
      )}
    </>
  );
};

export default TransactionOverrides;
