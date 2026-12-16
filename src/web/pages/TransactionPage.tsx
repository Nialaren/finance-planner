import type { Transaction } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import DetailPage from "../components/DetailPage";
import TransactionDetails from "../components/TransactionDetails";

type Props = BudgetViewProps & { transaction: Transaction };

const TransactionPage: React.FC<Props> = (props) => (
  <DetailPage
    backTo={props.transaction.frequency ? "scheduled" : "transactions"}
  >
    <section className="card">
      <TransactionDetails {...props} />
    </section>
  </DetailPage>
);

export default TransactionPage;
