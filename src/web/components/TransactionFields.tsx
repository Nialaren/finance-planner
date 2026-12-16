import type { Transaction } from "../../domain/transactions";
import CurrencyField from "./CurrencyField";

type Props =
  | {
      transaction: Transaction;
      defaults?: never;
      repeat?: never;
    }
  | {
      transaction?: never;
      defaults: { currency: string; date: string };
      repeat: { value: string; onChange: (value: string) => void };
    };

const TransactionFields: React.FC<Props> = ({
  transaction,
  defaults,
  repeat,
}) => {
  const { currency, date } = transaction ?? defaults;
  const frequency = repeat?.value ?? transaction?.frequency;

  return (
    <>
      <label className="span-two">
        Name
        <input
          name="name"
          defaultValue={transaction?.name}
          placeholder={transaction ? undefined : "e.g. Monthly salary"}
          maxLength={120}
          required
        />
      </label>
      <label>
        Type
        <select
          name="direction"
          defaultValue={transaction?.direction ?? "expense"}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </label>
      <label>
        Amount
        <input
          name="amount"
          inputMode="decimal"
          defaultValue={transaction?.amount}
          placeholder={transaction ? undefined : "0.00"}
          required
        />
      </label>
      <CurrencyField label="Currency" name="currency" defaultValue={currency} />
      <label>
        {transaction?.frequency ? "Start date" : "Date"}
        <input name="date" type="date" defaultValue={date} required />
      </label>
      {(repeat || frequency) && (
        <label>
          Repeat
          <select
            name="frequency"
            value={repeat?.value}
            defaultValue={transaction?.frequency ?? undefined}
            onChange={
              repeat && ((event) => repeat.onChange(event.target.value))
            }
          >
            {repeat && <option value="">One time</option>}
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </label>
      )}
      {frequency && (
        <label>
          End date <span className="optional">optional</span>
          <input
            name="endDate"
            type="date"
            defaultValue={transaction?.endDate ?? ""}
          />
        </label>
      )}
    </>
  );
};

export default TransactionFields;
