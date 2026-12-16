import { monthSchema } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import DetailPage from "../components/DetailPage";
import MonthNavigation from "../components/MonthNavigation";
import MonthlyTransactionDetails from "../components/MonthlyTransactionDetails";

type Props = BudgetViewProps & { month: string };

const MonthlyTransactionsPage: React.FC<Props> = ({ month, ...props }) => {
  const valid = monthSchema.safeParse(month).success;

  return (
    <DetailPage backTo="dashboard">
      <MonthNavigation
        today={props.data.today}
        selectedMonth={valid ? month : undefined}
      />
      {valid ? (
        <MonthlyTransactionDetails {...props} month={month} />
      ) : (
        <div className="card alert" role="alert">
          Invalid month. Choose a month to view its transactions.
        </div>
      )}
    </DetailPage>
  );
};

export default MonthlyTransactionsPage;
