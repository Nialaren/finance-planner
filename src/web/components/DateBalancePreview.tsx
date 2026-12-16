import { useState } from "react";
import { balanceAtDate, dateSchema } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import { money } from "../format";

const DateBalancePreview: React.FC<BudgetViewProps> = ({
  data,
  action,
  pending,
}) => {
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const savedDate = data.dashboardBalanceDate;
  const date = draftDate ?? savedDate ?? data.today;
  const valid = dateSchema.safeParse(date).success;
  const result = valid
    ? balanceAtDate(
        data.transactions,
        data.exceptions,
        data.baseCurrency,
        data.rates,
        data.overrides,
        date,
        data.today,
        data.scheduleProgress,
        data.actualBalances,
      )
    : null;
  async function saveDate(balanceDate: string | null) {
    if (
      (balanceDate === null && savedDate === null) ||
      (await action("/api/settings/dashboard", "PUT", { balanceDate }))
    ) {
      setDraftDate(null);
    }
  }

  let preview;
  if (!result) {
    preview = <p className="muted">Choose a valid date.</p>;
  } else if (result.balance === null) {
    preview = (
      <p className="preview-missing">
        Rate needed: {result.missingCurrencies.join(", ")} → {data.baseCurrency}
      </p>
    );
  } else {
    preview = <strong>{money(result.balance, data.baseCurrency)}</strong>;
  }

  return (
    <section
      className="summary-card date-preview"
      aria-labelledby="date-preview-title"
    >
      <h2 id="date-preview-title">Balance on a date</h2>
      <label>
        Preview date
        <input
          type="date"
          value={date}
          disabled={pending}
          onChange={(event) => setDraftDate(event.target.value)}
        />
      </label>
      <div aria-live="polite">
        {preview}
        {result && (
          <small>
            {date > data.today
              ? "Projected · includes planned transactions"
              : "Recorded balance · through selected date"}
          </small>
        )}
        {savedDate === date && <small>Saved to dashboard</small>}
      </div>
      <div className="preview-actions">
        <button
          className="button secondary"
          disabled={pending || !valid || date === savedDate}
          onClick={() => void saveDate(date)}
        >
          Save date
        </button>
        {(savedDate !== null || draftDate !== null) && (
          <button
            className="text-button"
            disabled={pending}
            onClick={() => void saveDate(null)}
          >
            Use today
          </button>
        )}
      </div>
    </section>
  );
};

export default DateBalancePreview;
