import type { FormEvent } from "react";
import type { BudgetViewProps } from "../budgetApi";
import CurrencyField from "../components/CurrencyField";
import DetailPage from "../components/DetailPage";

const PreferencesPage: React.FC<BudgetViewProps> = ({
  data,
  action,
  pending,
}) => {
  async function base(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    await action("/api/settings/base", "PUT", {
      currency: String(values.get("currency")).toUpperCase(),
    });
  }
  async function rate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    if (
      await action("/api/rates", "PUT", {
        source: String(values.get("source")).toUpperCase(),
        target: String(values.get("target")).toUpperCase(),
        rate: values.get("rate"),
      })
    )
      form.reset();
  }

  return (
    <DetailPage backTo="dashboard">
      <section className="card settings-card">
        <h1 className="detail-title">Preferences</h1>
        <h2>Currency settings</h2>
        <p className="muted">
          Rates are your planning assumptions and also revalue history.
        </p>
        <form className="inline-form" onSubmit={base}>
          <CurrencyField
            key={data.baseCurrency}
            label="Base currency"
            name="currency"
            defaultValue={data.baseCurrency}
          />
          <button className="button secondary" disabled={pending}>
            Update base
          </button>
        </form>
        <div className="divider" />
        <h2>Global exchange rates</h2>
        <p className="muted small">
          1 unit of source = rate units of target. Transaction overrides take
          priority.
        </p>
        <form className="rate-form" onSubmit={rate}>
          <CurrencyField label="Source" name="source" placeholder="EUR" />
          <CurrencyField
            key={data.baseCurrency}
            label="Target"
            name="target"
            defaultValue={data.baseCurrency}
          />
          <label>
            Rate
            <input name="rate" inputMode="decimal" placeholder="25" required />
          </label>
          <button className="button secondary" disabled={pending}>
            Save rate
          </button>
        </form>
        {data.rates.length > 0 && (
          <ul className="rate-list">
            {data.rates.map((item) => (
              <li key={`${item.source}-${item.target}`}>
                <span>
                  {item.source} → {item.target}
                </span>
                <strong>{item.rate}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </DetailPage>
  );
};

export default PreferencesPage;
