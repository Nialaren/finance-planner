import { useState } from "react";
import type { BudgetViewProps } from "../budgetApi";
import { money } from "../format";

const ActualBalanceReconciliation: React.FC<BudgetViewProps> = ({
  data,
  action,
  pending,
}) => {
  const latest = (data.actualBalances ?? []).at(-1);
  const [amount, setAmount] = useState(latest?.amount ?? "");
  const [currency, setCurrency] = useState(
    latest?.currency ?? data.baseCurrency,
  );
  const [date, setDate] = useState(data.today);

  async function saveActualBalance(event: React.FormEvent) {
    event.preventDefault();
    await action("/api/actual-balances", "PUT", {
      amount,
      currency: currency.toUpperCase(),
      date,
    });
  }

  const reconciliation = data.reconciliation;
  let difference = "No actual balance saved";
  let detail = "Compare your real balance with known transactions.";
  if (reconciliation?.actualBalance) {
    difference = money(reconciliation.difference, data.baseCurrency);
    detail = `Unknown adjustment from ${reconciliation.actualBalance.date}`;
  }

  return (
    <section
      className="summary-card actual-reconciliation"
      aria-labelledby="actual-reconciliation-title"
    >
      <div>
        <h2 id="actual-reconciliation-title">Actual budget balance</h2>
        <p className="muted">
          The difference is carried as an unknown adjustment.
        </p>
      </div>
      <form className="actual-balance-form" onSubmit={saveActualBalance}>
        <label>
          Amount
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            required
            disabled={pending}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Currency
          <input
            type="text"
            value={currency}
            maxLength={3}
            pattern="[A-Za-z]{3}"
            required
            disabled={pending}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
          />
        </label>
        <label>
          As of
          <input
            type="date"
            max={data.today}
            value={date}
            required
            disabled={pending}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <button className="button primary" disabled={pending} type="submit">
          Reconcile
        </button>
      </form>
      <div aria-live="polite">
        <strong>{difference}</strong>
        <small>{detail}</small>
      </div>
    </section>
  );
};

export default ActualBalanceReconciliation;
