import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { nextMonth } from "../../domain/transactions";
import type { BudgetViewProps } from "../budgetApi";
import { monthLabel } from "../format";
import MonthPicker from "./MonthPicker";
import MonthlyTransactionDetails from "./MonthlyTransactionDetails";

type Tab = "current" | "next" | "chosen";

const MonthlyTransactionTabs: React.FC<BudgetViewProps> = (props) => {
  const id = useId();
  const chooser = useRef<HTMLDivElement>(null);
  const chosenButton = useRef<HTMLButtonElement>(null);
  const current = props.data.today.slice(0, 7);
  const next = nextMonth(current);
  const [picked, setPicked] = useState<string>();
  const [active, setActive] = useState<Tab>("current");
  const [picking, setPicking] = useState(false);
  const tabs: { key: Tab; month?: string; label: string }[] = [
    { key: "current", month: current, label: "Current month" },
    { key: "next", month: next, label: "Next month" },
    {
      key: "chosen",
      month: picked,
      label: picked ? `Choose ${monthLabel(picked, "long")}` : "Choose month",
    },
  ];
  const tabId = (key: Tab) => `${id}-tab-${key}`;
  const panelId = (key: Tab) => `${id}-panel-${key}`;

  useEffect(() => {
    if (picking) chooser.current?.querySelector("input")?.focus();
  }, [picking]);

  function activate(key: Tab) {
    if (key === "chosen" && (!picked || active === "chosen")) {
      setPicking(!picking);
      return;
    }
    setActive(key);
    setPicking(false);
  }

  function closePicker() {
    setPicking(false);
    chosenButton.current?.focus();
  }

  function choose(month: string) {
    setPicked(month);
    setActive("chosen");
    closePicker();
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let target: number;
    switch (event.key) {
      case "ArrowLeft":
        target = (index + tabs.length - 1) % tabs.length;
        break;
      case "ArrowRight":
        target = (index + 1) % tabs.length;
        break;
      case "Home":
        target = 0;
        break;
      case "End":
        target = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const { key, month } = tabs[target];
    if (month) setActive(key);
    setPicking(false);
    event.currentTarget.ownerDocument.getElementById(tabId(key))?.focus();
  }

  return (
    <section
      className="monthly-transaction-tabs"
      aria-label="Monthly transactions"
    >
      <div className="month-navigation">
        <div
          className="month-navigation"
          role="tablist"
          aria-label="Transaction months"
        >
          {tabs.map(({ key, label }, index) => (
            <button
              className="button secondary"
              key={key}
              id={tabId(key)}
              ref={key === "chosen" ? chosenButton : undefined}
              type="button"
              role="tab"
              aria-selected={key === active}
              aria-controls={panelId(key)}
              tabIndex={key === active ? 0 : -1}
              onClick={() => activate(key)}
              onKeyDown={(event) => moveTab(event, index)}
            >
              {label}
            </button>
          ))}
        </div>
        <a className="button secondary" href="/transactions">
          All transactions
        </a>
      </div>
      {picking && (
        <div
          className="month-picker"
          ref={chooser}
          onKeyDown={(event) => {
            if (event.key === "Escape") closePicker();
          }}
        >
          <MonthPicker
            month={
              picked ?? tabs.find((tab) => tab.key === active)?.month ?? current
            }
            onChoose={choose}
          />
        </div>
      )}
      {tabs.map(({ key, month }) => (
        <div
          key={key}
          id={panelId(key)}
          role="tabpanel"
          aria-labelledby={tabId(key)}
          hidden={key !== active}
          tabIndex={key === active ? 0 : undefined}
        >
          {key === active && month && (
            <MonthlyTransactionDetails {...props} month={month} embedded />
          )}
        </div>
      ))}
    </section>
  );
};

export default MonthlyTransactionTabs;
