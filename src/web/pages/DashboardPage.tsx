import type { BudgetViewProps } from "../budgetApi";
import BalanceSummary from "../components/BalanceSummary";
import ActualBalanceReconciliation from "../components/ActualBalanceReconciliation";
import DateBalancePreview from "../components/DateBalancePreview";
import ForecastChart from "../components/ForecastChart";
import MonthlyTransactionTabs from "../components/MonthlyTransactionTabs";
import { monthLabel } from "../format";

const DashboardPage: React.FC<BudgetViewProps> = ({
  data,
  action,
  pending,
}) => {
  const currentMonth = data.forecast[3];
  const finalMonth = data.forecast[11];
  return (
    <>
      <nav className="dashboard-actions" aria-label="Dashboard actions">
        <a className="button secondary" href="/transactions/scheduled">
          Scheduled transactions
        </a>
        <a className="button secondary" href="/preferences">
          Preferences
        </a>
        <a className="button primary" href="/transactions/new">
          + Add transaction
        </a>
      </nav>
      <div className="summary-grid">
        <BalanceSummary
          label="Balance today"
          icon="↗"
          balance={data.actual.balance}
          currency={data.baseCurrency}
          caption={data.today}
          highlighted
        />
        <BalanceSummary
          label="End of this month"
          icon="◷"
          balance={currentMonth.balance}
          currency={data.baseCurrency}
          caption={`Projected · ${monthLabel(currentMonth.month)}`}
        />
        <BalanceSummary
          label="End of forecast"
          icon="◇"
          balance={finalMonth.balance}
          currency={data.baseCurrency}
          caption={`Projected · ${monthLabel(finalMonth.month)}`}
        />
        <DateBalancePreview data={data} action={action} pending={pending} />
        <ActualBalanceReconciliation
          data={data}
          action={action}
          pending={pending}
        />
      </div>
      {data.forecast.some((point) => point.balance === null) && (
        <div className="notice" role="status">
          Some balances are unavailable. Add the missing exchange rates in{" "}
          <a href="/preferences">Preferences</a>.
        </div>
      )}
      <div className="main-column">
        <section className="card forecast-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LOOKING AHEAD</p>
              <h2>Daily budget balance</h2>
              <p className="muted">
                Daily closing balances, including projected transactions.
              </p>
            </div>
          </div>
          <ForecastChart data={data} />
        </section>
        <MonthlyTransactionTabs data={data} action={action} pending={pending} />
        <p className="footnote">
          Your data stays in your local SQLite database. Forecasts are planning
          estimates, not financial advice.
        </p>
      </div>
    </>
  );
};

export default DashboardPage;
