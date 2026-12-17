import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatedAxis,
  AnimatedGrid,
  LineSeries,
  Tooltip,
  XYChart,
} from "@visx/xychart";
import { balanceAtDate } from "../../domain/transactions";
import type { BudgetSnapshot } from "../../application/budget";
import { money } from "../format";

type Props = {
  data: BudgetSnapshot;
};

type DailyPoint = {
  date: string;
  balance: string | null;
  missingCurrencies: string[];
};

type ChartPoint = {
  date: Date;
  balance: number;
  amount: string;
};

const chartRanges = [
  { label: "30 days", days: 30 },
  { label: "3 months", days: 90 },
  { label: "6 months", days: 180 },
  { label: "1 year", days: 365 },
] as const;

function dateLabel(date: string, options: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
    ...options,
  }).format(new Date(`${date}T00:00:00Z`));
}

const ForecastChart: React.FC<Props> = ({ data }) => {
  const [rangeDays, setRangeDays] = useState<number>(chartRanges[0].days);
  const [chartWidth, setChartWidth] = useState(800);
  const chartContainer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = chartContainer.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setChartWidth(Math.floor(width));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const points = useMemo(() => {
    const date = new Date(`${data.today}T00:00:00Z`);
    const dailyPoints: DailyPoint[] = [];

    for (let day = 0; day <= rangeDays; day++) {
      if (date.getUTCFullYear() > 9999) break;
      const currentDate = date.toISOString().slice(0, 10);
      dailyPoints.push({
        date: currentDate,
        ...balanceAtDate(
          data.transactions,
          data.exceptions,
          data.baseCurrency,
          data.rates,
          data.overrides,
          currentDate,
          data.today,
          data.scheduleProgress,
          data.actualBalances,
        ),
      });
      date.setUTCDate(date.getUTCDate() + 1);
    }

    return dailyPoints;
  }, [data, rangeDays]);

  const segments = useMemo(() => {
    const result: ChartPoint[][] = [];
    let segment: ChartPoint[] = [];

    for (const point of points) {
      if (point.balance === null || !Number.isFinite(Number(point.balance))) {
        if (segment.length > 0) result.push(segment);
        segment = [];
      } else {
        segment.push({
          date: new Date(`${point.date}T00:00:00Z`),
          balance: Number(point.balance),
          amount: point.balance,
        });
      }
    }
    if (segment.length > 0) result.push(segment);
    return result;
  }, [points]);

  const firstDate = points[0]?.date ?? data.today;
  const lastDate = points.at(-1)?.date ?? data.today;
  const start = new Date(`${firstDate}T00:00:00Z`);
  const end = new Date(`${lastDate}T00:00:00Z`);
  if (start.valueOf() === end.valueOf()) end.setUTCHours(23, 59, 59, 999);

  return (
    <>
      <div className="chart-toolbar">
        <p className="chart-range-label">
          Showing {dateLabel(firstDate)} – {dateLabel(lastDate)}
        </p>
        <div
          className="chart-range-controls"
          role="group"
          aria-label="Chart date range"
        >
          {chartRanges.map((range) => (
            <button
              aria-pressed={rangeDays === range.days}
              className="chart-range-button"
              key={range.days}
              onClick={() => setRangeDays(range.days)}
              type="button"
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>
      <div
        aria-label={`Daily budget balance from ${dateLabel(firstDate)} to ${dateLabel(lastDate)}. Hover over the line to see the balance for a date.`}
        className="chart-wrap"
        role="img"
        ref={chartContainer}
      >
        <XYChart
          accessibilityLabel={`Daily budget balance from ${dateLabel(firstDate)} to ${dateLabel(lastDate)}. Hover over the line to see the balance for a date.`}
          height={320}
          margin={{ top: 16, right: 24, bottom: 40, left: 76 }}
          width={chartWidth}
          xScale={{ type: "time", domain: [start, end] }}
          yScale={{ type: "linear", nice: true }}
        >
          <AnimatedGrid columns={false} numTicks={4} />
          <AnimatedAxis
            orientation="bottom"
            numTicks={Math.min(7, rangeDays)}
            tickFormat={(value) =>
              dateLabel(
                (value instanceof Date ? value : new Date(value))
                  .toISOString()
                  .slice(0, 10),
                { year: undefined },
              )
            }
          />
          <AnimatedAxis
            orientation="left"
            numTicks={4}
            tickFormat={(value) =>
              money(String(value), data.baseCurrency, false)
            }
          />
          {segments.map((segment, index) => (
            <LineSeries
              colorAccessor={() => "#2f7861"}
              data={segment}
              dataKey={`Budget balance ${index}`}
              key={index}
              stroke="#2f7861"
              strokeWidth={2.5}
              xAccessor={(point: ChartPoint | undefined) => point?.date ?? end}
              yAccessor={(point: ChartPoint | undefined) => point?.balance ?? 0}
            />
          ))}
          <Tooltip<ChartPoint>
            snapTooltipToDatumX
            showSeriesGlyphs
            showVerticalCrosshair
            renderTooltip={({ tooltipData }) => {
              const point = tooltipData?.nearestDatum?.datum;
              if (!point) return null;
              return (
                <div className="chart-tooltip-content">
                  <span>
                    {dateLabel(point.date.toISOString().slice(0, 10))}
                  </span>
                  <strong>{money(point.amount, data.baseCurrency)}</strong>
                </div>
              );
            }}
          />
        </XYChart>
      </div>
      {points.some((point) => point.balance === null) && (
        <p className="chart-missing" role="status">
          Some daily balances are unavailable because exchange rates are
          missing.
        </p>
      )}
      <details className="table-details">
        <summary>View daily balances</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.date}>
                  <td>{dateLabel(point.date)}</td>
                  <td>
                    {point.balance === null
                      ? `Missing ${point.missingCurrencies.join(", ")} rate`
                      : money(point.balance, data.baseCurrency)}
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
