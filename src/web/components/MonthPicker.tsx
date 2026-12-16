import type { FormEvent } from "react";
import { monthSchema } from "../../domain/transactions";

type Props = {
  month: string;
  onChoose?: (month: string) => void;
};

const MonthPicker: React.FC<Props> = ({ month, onChoose }) => {
  function choose(event: FormEvent<HTMLFormElement>) {
    if (!onChoose) return;
    event.preventDefault();
    const result = monthSchema.safeParse(
      new FormData(event.currentTarget).get("month"),
    );
    if (!result.success) return;
    onChoose(result.data);
  }

  return (
    <form
      className="inline-form"
      action="/transactions/month"
      onSubmit={choose}
    >
      <label>
        Month
        <input
          key={month}
          type="month"
          name="month"
          defaultValue={month}
          min="0001-01"
          max="9999-12"
          pattern="[0-9]{4}-(0[1-9]|1[0-2])"
          placeholder="YYYY-MM"
          required
        />
      </label>
      <button className="button primary">View month</button>
    </form>
  );
};

export default MonthPicker;
