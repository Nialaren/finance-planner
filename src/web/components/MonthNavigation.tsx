import { nextMonth } from "../../domain/transactions";
import MonthPicker from "./MonthPicker";

type Props = { today: string; selectedMonth?: string };

const MonthNavigation: React.FC<Props> = ({ today, selectedMonth }) => {
  const currentMonth = today.slice(0, 7);

  return (
    <nav className="month-navigation" aria-label="Transaction months">
      <a
        className="button secondary"
        href={`/transactions/month?month=${currentMonth}`}
      >
        Current month
      </a>
      <a
        className="button secondary"
        href={`/transactions/month?month=${nextMonth(currentMonth)}`}
      >
        Next month
      </a>
      <details className="month-picker">
        <summary className="button secondary">Choose month</summary>
        <MonthPicker month={selectedMonth ?? currentMonth} />
      </details>
      <a className="button secondary" href="/transactions">
        All transactions
      </a>
    </nav>
  );
};

export default MonthNavigation;
