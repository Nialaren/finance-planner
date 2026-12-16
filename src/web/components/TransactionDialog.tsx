import { useEffect, useId, useRef } from "react";
import type { Transaction } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import TransactionDetails from "./TransactionDetails";

type Props = BudgetViewProps & {
  transaction: Transaction;
  error?: string;
  onDismiss: () => void;
};

const TransactionDialog: React.FC<Props> = ({ error, onDismiss, ...props }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog
      className="card transaction-dialog"
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onDismiss}
      onCancel={(event) => {
        if (props.pending) event.preventDefault();
      }}
    >
      <div className="transaction-dialog-actions">
        <button
          className="button secondary"
          type="button"
          disabled={props.pending}
          onClick={() => dialog.current?.close()}
        >
          Close
        </button>
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <TransactionDetails {...props} titleId={titleId} />
    </dialog>
  );
};

export default TransactionDialog;
