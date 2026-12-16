import { monthlyBudget } from "../../application/budget";
import type { BudgetViewProps } from "../budgetApi";
import { monthLabel } from "../format";
import BalanceSummary from "./BalanceSummary";
import TransactionList from "./TransactionList";

type Props = BudgetViewProps & { month: string; embedded?: boolean };

const MonthlyTransactionDetails: React.FC<Props> = ({
  month,
  embedded,
  ...props
}) => {
  const { data } = props;
  const report = monthlyBudget(data, month);
  const projected = report.endDate > data.today;
  const Heading = embedded ? "h2" : "h1";
  const caption = projected
    ? "Includes planned transactions"
    : "Recorded transactions";
  const captionWithRates = (missingCurrencies: string[], fallback: string) =>
    missingCurrencies.length
      ? `Missing rates: ${missingCurrencies.join(", ")} → ${data.baseCurrency}`
      : fallback;

  return (
    <div className="monthly-transaction-details">
      <Heading className="detail-title">{monthLabel(month, "long")}</Heading>
      <div className="summary-grid">
        <BalanceSummary
          label="Total income"
          icon="↙"
          balance={report.income.balance}
          currency={data.baseCurrency}
          caption={captionWithRates(report.income.missingCurrencies, caption)}
        />
        <BalanceSummary
          label="Total expenses"
          icon="↗"
          balance={report.expenses.balance}
          currency={data.baseCurrency}
          caption={captionWithRates(report.expenses.missingCurrencies, caption)}
        />
        <BalanceSummary
          label="Month-end balance"
          icon="◷"
          balance={report.closing.balance}
          currency={data.baseCurrency}
          caption={captionWithRates(
            report.closing.missingCurrencies,
            projected ? `Projected · ${report.endDate}` : report.endDate,
          )}
          highlighted
        />
      </div>
      <TransactionList
        {...props}
        entries={report.entries}
        description={caption}
        emptyMessage="No transactions this month."
      />
    </div>
  );
};

export default MonthlyTransactionDetails;
