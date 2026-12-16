import type { ForecastPoint } from "../../domain/transactions";
import { money, monthLabel } from "../format";

type Props = {
  points: ForecastPoint[];
  currency: string;
};

function forecastStatus(index: number) {
  if (index < 3) return "Historical";
  if (index === 3) return "Current / projected";
  return "Projected";
}

const ForecastChart: React.FC<Props> = ({ points, currency }) => {
  const numbers = points.map((point) =>
    point.balance === null ? null : Number(point.balance),
  );
  const valid = numbers.filter(
    (value): value is number => value !== null && Number.isFinite(value),
  );
  const low = Math.min(0, ...valid);
  const high = Math.max(0, ...valid);
  const spread = high - low || 1;
  const x = (index: number) => 28 + (index * 744) / 11;
  const y = (value: number) => 20 + ((high - value) / spread) * 170;

  return (
    <>
      <div className="chart-wrap">
        <svg
          viewBox="0 0 800 238"
          role="img"
          aria-label="Monthly closing balance, from three months ago to eight months ahead. Current and future months are projected. Exact values are in the table below."
        >
          {[0, 0.5, 1].map((step) => (
            <line
              className="chart-grid"
              key={step}
              x1="28"
              x2="772"
              y1={20 + step * 170}
              y2={20 + step * 170}
            />
          ))}
          {numbers.map((value, index) => {
            const previous = numbers[index - 1];
            if (
              value === null ||
              previous == null ||
              !Number.isFinite(value) ||
              !Number.isFinite(previous)
            ) {
              return null;
            }
            return (
              <line
                className="chart-line"
                key={points[index].month}
                data-projected={index >= 3 || undefined}
                x1={x(index - 1)}
                y1={y(previous)}
                x2={x(index)}
                y2={y(value)}
              />
            );
          })}
          {numbers.map((value, index) =>
            value !== null && Number.isFinite(value) ? (
              <circle
                className="chart-point"
                key={points[index].month}
                data-projected={index >= 3 || undefined}
                cx={x(index)}
                cy={y(value)}
                r="4"
              />
            ) : null,
          )}
          {points.map((point, index) => (
            <text
              className="chart-label"
              key={point.month}
              x={x(index)}
              y="220"
              textAnchor="middle"
            >
              {monthLabel(point.month)}
            </text>
          ))}
        </svg>
      </div>
      <div className="chart-legend">
        <span>
          <i className="legend-line" /> Historical
        </span>
        <span>
          <i className="legend-line dashed" /> Projected month-end
        </span>
      </div>
      <details className="table-details">
        <summary>View monthly balances</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Status</th>
                <th>Closing balance</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point, index) => (
                <tr key={point.month}>
                  <td>{monthLabel(point.month)}</td>
                  <td>{forecastStatus(index)}</td>
                  <td>
                    {point.balance === null
                      ? `Missing ${point.missingCurrencies.join(", ")} rate`
                      : money(point.balance, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
};

export default ForecastChart;
