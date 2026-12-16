import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { BudgetSnapshot } from "../application/budget";
import { request, type BudgetViewProps } from "./budgetApi";
import TransactionDialog from "./components/TransactionDialog";
import AddTransactionPage from "./pages/AddTransactionPage";
import DashboardPage from "./pages/DashboardPage";
import MonthlyTransactionsPage from "./pages/MonthlyTransactionsPage";
import PreferencesPage from "./pages/PreferencesPage";
import ScheduledTransactionsPage from "./pages/ScheduledTransactionsPage";
import TransactionPage from "./pages/TransactionPage";
import TransactionsPage from "./pages/TransactionsPage";
import { TransactionDialogContext } from "./transactionDialogContext";

function renderPage(props: BudgetViewProps) {
  const path = window.location.pathname.replace(/\/$/, "");
  if (path === "/transactions") return <TransactionsPage {...props} />;
  if (path === "/transactions/month") {
    const params = new URLSearchParams(window.location.search);
    const month = params.get("month") ?? props.data.today.slice(0, 7);
    return <MonthlyTransactionsPage key={month} {...props} month={month} />;
  }
  if (path === "/transactions/new") {
    const params = new URLSearchParams(window.location.search);
    const fromScheduled =
      params.get("scheduled") === "1" || params.get("recurring") === "1";
    return <AddTransactionPage {...props} fromScheduled={fromScheduled} />;
  }
  if (path === "/preferences") return <PreferencesPage {...props} />;
  if (path === "/transactions/scheduled" || path === "/transactions/recurring")
    return <ScheduledTransactionsPage {...props} />;

  const detailId = /^\/transactions\/([^/]+)$/.exec(path)?.[1];
  if (detailId) {
    const transaction = props.data.transactions.find(
      (item) => item.id === detailId,
    );
    if (transaction) {
      return (
        <TransactionPage
          key={transaction.id}
          {...props}
          transaction={transaction}
        />
      );
    }
    return (
      <div className="card alert" role="alert">
        Transaction not found. <a href="/transactions">Back to transactions</a>
      </div>
    );
  }
  return <DashboardPage {...props} />;
}

const App: React.FC = () => {
  const [dialogId, setDialogId] = useState<string | null>(null);
  const client = useQueryClient();
  const budget = useQuery({
    queryKey: ["budget"],
    queryFn: () => request<BudgetSnapshot>("/api/budget"),
    refetchInterval: 60_000,
  });
  const mutation = useMutation({
    mutationFn: ({
      url,
      method,
      data,
    }: {
      url: string;
      method: string;
      data?: unknown;
    }) => request(url, method, data),
    onSuccess: () => client.invalidateQueries({ queryKey: ["budget"] }),
  });
  const action: BudgetViewProps["action"] = async (url, method, data) => {
    try {
      await mutation.mutateAsync({ url, method, data });
      return true;
    } catch {
      return false;
    }
  };

  let content;
  if (budget.isPending) {
    content = <div className="card empty">Loading your budget…</div>;
  } else if (budget.isError || !budget.data) {
    content = (
      <div className="card alert" role="alert">
        Could not load your budget. Make sure the local server is running.{" "}
        {budget.error?.message}
      </div>
    );
  } else {
    const props = { data: budget.data, action, pending: mutation.isPending };
    const transaction = budget.data.transactions.find(
      (item) => item.id === dialogId,
    );
    content = (
      <>
        {!transaction && mutation.isError && (
          <div className="alert" role="alert">
            {mutation.error.message}
          </div>
        )}
        <TransactionDialogContext
          value={(id) => {
            mutation.reset();
            setDialogId(id);
          }}
        >
          {renderPage(props)}
        </TransactionDialogContext>
        {transaction && (
          <TransactionDialog
            key={transaction.id}
            {...props}
            transaction={transaction}
            error={mutation.error?.message}
            onDismiss={() => {
              setDialogId(null);
              mutation.reset();
            }}
          />
        )}
      </>
    );
  }

  return (
    <main className="page" id="overview">
      {content}
    </main>
  );
};

export default App;
