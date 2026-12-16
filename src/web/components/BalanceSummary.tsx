import { money } from "../format";

type Props = {
  label: string;
  icon: string;
  balance: string | null;
  currency: string;
  caption: string;
  highlighted?: boolean;
};

const BalanceSummary: React.FC<Props> = ({
  label,
  icon,
  balance,
  currency,
  caption,
  highlighted,
}) => {
  return (
    <div className="summary-card" data-highlighted={highlighted || undefined}>
      <p>
        {label} <span>{icon}</span>
      </p>
      <strong>{money(balance, currency)}</strong>
      <small>{caption}</small>
    </div>
  );
};

export default BalanceSummary;
