// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../src/web/App";
import { dashboardSampleTransactions } from "./fixtures/dashboard-sample";

Object.defineProperties(HTMLDialogElement.prototype, {
  showModal: {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  },
  close: {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    },
  },
});

const initial = {
  today: "2026-01-20",
  transactions: [],
  exceptions: {},
  baseCurrency: "CZK",
  dashboardBalanceDate: null as string | null,
  rates: [],
  overrides: [],
  occurrences: {},
  scheduleProgress: {},
  actualBalances: [] as Array<{
    date: string;
    amount: string;
    currency: string;
  }>,
  reconciliation: {
    actualBalance: null as null | {
      date: string;
      amount: string;
      currency: string;
    },
    difference: null as string | null,
    missingCurrencies: [] as string[],
  },
  actual: { balance: "0", missingCurrencies: [] },
  forecast: [
    "2025-10",
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02",
    "2026-03",
    "2026-04",
    "2026-05",
    "2026-06",
    "2026-07",
    "2026-08",
    "2026-09",
  ].map((month) => ({ month, balance: "0", missingCurrencies: [] })),
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

function renderApp() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: ResizeObserverCallback) {}

      observe(target: Element) {
        this.callback(
          [
            {
              target,
              contentRect: { width: 1200 } as DOMRectReadOnly,
            } as ResizeObserverEntry,
          ],
          this as unknown as ResizeObserver,
        );
      }

      unobserve() {}
      disconnect() {}
    },
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  return client;
}

describe("web interface", () => {
  it("saves an actual balance and shows its unknown adjustment", async () => {
    const snapshot = {
      ...initial,
      actual: { balance: "112.50", missingCurrencies: [] },
      actualBalances: [
        { date: "2026-01-20", amount: "112.50", currency: "CZK" },
      ],
      reconciliation: {
        actualBalance: {
          date: "2026-01-20",
          amount: "112.50",
          currency: "CZK",
        },
        difference: "12.50",
        missingCurrencies: [],
      },
    };
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => ({
      ok: true,
      json: async () => (options?.method === "PUT" ? { ok: true } : snapshot),
    }));
    vi.stubGlobal("fetch", fetchMock);
    renderApp();
    const amount = (await screen.findByLabelText("Amount")) as HTMLInputElement;
    await userEvent.clear(amount);
    await userEvent.type(amount, "112.50");
    await userEvent.click(screen.getByRole("button", { name: "Reconcile" }));
    await waitFor(() => {
      const put = fetchMock.mock.calls.find(
        ([, options]) => options?.method === "PUT",
      );
      expect(put?.[0]).toBe("/api/actual-balances");
      expect(JSON.parse(String(put?.[1]?.body))).toEqual({
        amount: "112.50",
        currency: "CZK",
        date: "2026-01-20",
      });
    });
    expect(screen.getByText("CZK 12.50")).toBeTruthy();
    expect(screen.getByText("Unknown adjustment from 2026-01-20")).toBeTruthy();
  });

  it("previews and remembers the balance on a chosen date", async () => {
    const snapshot = {
      ...initial,
      transactions: [
        {
          id: "income",
          name: "Pay",
          direction: "income",
          amount: "123.45",
          currency: "CZK",
          date: "2026-03-15",
          frequency: null,
          endDate: null,
        },
      ],
    };
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === "/api/settings/dashboard" && options?.method === "PUT") {
        snapshot.dashboardBalanceDate = JSON.parse(
          String(options.body),
        ).balanceDate;
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({ ...snapshot }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = renderApp();
    const date = (await screen.findByLabelText(
      "Preview date",
    )) as HTMLInputElement;
    expect(date.value).toBe("2026-01-20");
    fireEvent.change(date, { target: { value: "2026-03-15" } });
    expect(screen.getByText("CZK 123.45")).toBeTruthy();
    expect(
      screen.getByText("Projected · includes planned transactions"),
    ).toBeTruthy();
    expect(
      fetchMock.mock.calls.some(([, options]) => options?.method === "PUT"),
    ).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Save date" }));
    expect(await screen.findByText("Saved to dashboard")).toBeTruthy();
    client.setQueryData(["budget"], {
      ...snapshot,
      transactions: [
        ...snapshot.transactions,
        {
          id: "extra",
          name: "Extra",
          direction: "income",
          amount: "10",
          currency: "CZK",
          date: "2026-03-15",
          frequency: null,
          endDate: null,
        },
      ],
    });
    await waitFor(() => expect(screen.getByText("CZK 133.45")).toBeTruthy());
    cleanup();
    renderApp();
    expect(
      ((await screen.findByLabelText("Preview date")) as HTMLInputElement)
        .value,
    ).toBe("2026-03-15");
    expect(screen.getByText("CZK 123.45")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Use today" }));
    await waitFor(() => {
      expect(
        (screen.getByLabelText("Preview date") as HTMLInputElement).value,
      ).toBe("2026-01-20");
      expect(snapshot.dashboardBalanceDate).toBeNull();
    });
  });

  it("reports missing rates for the selected date instead of a partial total", async () => {
    const snapshot = {
      ...initial,
      transactions: [
        {
          id: "income",
          name: "Pay",
          direction: "income",
          amount: "10",
          currency: "EUR",
          date: "2026-02-01",
          frequency: null,
          endDate: null,
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => snapshot })),
    );
    renderApp();
    const date = await screen.findByLabelText("Preview date");
    fireEvent.change(date, { target: { value: "2026-02-01" } });
    expect(screen.getByText("Rate needed: EUR → CZK")).toBeTruthy();
    fireEvent.change(date, { target: { value: "" } });
    expect(screen.getByText("Choose a valid date.")).toBeTruthy();
  });

  it("shows current month transactions below the graph and switches month tabs in place", async () => {
    const transaction = {
      direction: "income",
      currency: "CZK",
      frequency: null,
      endDate: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ...initial,
          today: "2026-12-15",
          transactions: [
            {
              ...transaction,
              id: "current",
              name: "December pay",
              date: "2026-12-15",
              amount: "12",
            },
            {
              ...transaction,
              id: "next",
              name: "January pay",
              date: "2027-01-15",
              amount: "25",
            },
            {
              ...transaction,
              id: "historical",
              name: "March pay",
              date: "2025-03-15",
              amount: "33",
            },
          ],
        }),
      })),
    );
    const user = userEvent.setup();
    renderApp();
    const chart = await screen.findByRole("img", {
      name: /daily budget balance/i,
    });
    const monthly = screen.getByRole("region", {
      name: "Monthly transactions",
    });
    expect(chart.closest("section")?.nextElementSibling).toBe(monthly);
    expect(chart.querySelector("svg")?.getAttribute("width")).toBe("1200");
    expect(
      screen.queryByRole("heading", { name: "Daily budget balance" }),
    ).toBeNull();
    const toolbar = chart.parentElement?.querySelector(".chart-toolbar");
    expect(toolbar?.querySelector(".chart-range-label")).toBeTruthy();
    const rangeGroup = screen.getByRole("group", { name: "Chart date range" });
    expect(toolbar?.contains(rangeGroup)).toBe(true);
    expect(
      within(rangeGroup)
        .getByRole("button", { name: "30 days" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await user.click(
      within(rangeGroup).getByRole("button", { name: "3 months" }),
    );
    expect(
      within(rangeGroup)
        .getByRole("button", { name: "3 months" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText(/Showing .* – Mar 15, 2027/)).toBeTruthy();
    const interactionLayer = chart.querySelector('rect[fill="transparent"]');
    expect(interactionLayer).toBeTruthy();
    fireEvent.pointerMove(interactionLayer!, {
      clientX: 80,
      clientY: 100,
    });
    const tooltipDate = await screen.findByText("Dec 15, 2026");
    expect(tooltipDate.parentElement?.textContent).toContain("CZK 45.00");
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByText("Plan today.", { exact: false })).toBeNull();
    expect(screen.queryByLabelText("Name")).toBeNull();
    expect(screen.queryByLabelText("Base currency")).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "All transactions" })
        .getAttribute("href"),
    ).toBe("/transactions");
    const currentPanel = within(
      screen.getByRole("tabpanel", { name: "Current month" }),
    );
    expect(
      currentPanel.getByRole("heading", { name: "December 2026" }),
    ).toBeTruthy();
    expect(
      currentPanel.getByRole("heading", { name: "December pay" }),
    ).toBeTruthy();
    expect(currentPanel.getByText("Total income")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "January pay" })).toBeNull();

    await user.click(screen.getByRole("tab", { name: "Next month" }));
    const nextPanel = within(
      screen.getByRole("tabpanel", { name: "Next month" }),
    );
    expect(
      nextPanel.getByRole("heading", { name: "January 2027" }),
    ).toBeTruthy();
    expect(
      nextPanel.getByRole("heading", { name: "January pay" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "December pay" })).toBeNull();

    const monthPickerTab = screen.getByRole("tab", {
      name: "Choose month",
      selected: false,
    });

    await user.click(monthPickerTab);
    const picker = screen.getByLabelText("Month") as HTMLInputElement;
    expect(picker.value).toBe("2027-01");
    fireEvent.change(picker, { target: { value: "2025-03" } });
    await user.click(screen.getByRole("button", { name: "View month" }));
    expect(
      screen.getByRole("tab", { name: "Choose March 2025", selected: true }),
    ).toBe(monthPickerTab);
    expect(
      screen.getByRole("tab", { name: "Next month", selected: false }),
    ).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(
      within(
        screen.getByRole("tabpanel", { name: "Choose March 2025" }),
      ).getByRole("heading", { name: "March pay" }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/");

    await user.click(monthPickerTab);
    fireEvent.change(screen.getByLabelText("Month"), {
      target: { value: "2027-01" },
    });
    await user.click(screen.getByRole("button", { name: "View month" }));
    expect(
      screen.getByRole("tab", { name: "Choose January 2027", selected: true }),
    ).toBe(monthPickerTab);
    expect(document.activeElement).toBe(monthPickerTab);
    await user.keyboard("{Home}");
    expect(
      screen.getByRole("tab", { name: "Current month", selected: true }),
    ).toBe(document.activeElement);
    expect(screen.getByRole("heading", { name: "December pay" })).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /add transaction/i })
        .getAttribute("href"),
    ).toBe("/transactions/new");
    expect(
      screen.getByRole("link", { name: "Preferences" }).getAttribute("href"),
    ).toBe("/preferences");
    expect(
      screen
        .getByRole("link", { name: "Scheduled transactions" })
        .getAttribute("href"),
    ).toBe("/transactions/scheduled");
  });

  it("renders the committed dashboard sample transactions in the chart", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ...initial,
          today: "2026-12-17",
          transactions: dashboardSampleTransactions,
        }),
      })),
    );
    renderApp();

    const chart = await screen.findByRole("img", {
      name: /daily budget balance/i,
    });
    expect(chart.querySelector("svg")?.getAttribute("width")).toBe("1200");
    expect(
      screen.getByText("Showing Dec 17, 2026 – Jan 16, 2027"),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Opening balance" }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { name: "Weekly groceries" }).length,
    ).toBeGreaterThan(0);
  });

  it.each([true, false])(
    "shows monthly activity and reconciled closing balance beyond the forecast (rates available: %s)",
    async (hasRate) => {
      window.history.pushState({}, "", "/transactions/month?month=2027-02");
      const entry = {
        currency: "CZK",
        direction: "income",
        frequency: null,
        endDate: null,
      };
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          json: async () => ({
            ...initial,
            transactions: [
              {
                ...entry,
                id: "opening",
                name: "Opening",
                amount: "1000",
                date: "2026-01-01",
              },
              {
                ...entry,
                id: "pay",
                name: "Salary",
                amount: "100",
                date: "2027-02-01",
              },
              {
                ...entry,
                id: "rent",
                name: "Rent",
                amount: "10",
                currency: "EUR",
                direction: "expense",
                date: "2027-01-31",
                frequency: "monthly",
                endDate: "2027-02-28",
              },
            ],
            exceptions: { rent: ["2027-01-31"] },
            overrides: hasRate
              ? [
                  {
                    transactionId: "rent",
                    source: "EUR",
                    target: "CZK",
                    rate: "2",
                  },
                ]
              : [],
            actualBalances: [
              { date: initial.today, amount: "1100", currency: "CZK" },
            ],
          }),
        })),
      );
      renderApp();
      expect(
        await screen.findByRole("heading", { name: "February 2027" }),
      ).toBeTruthy();
      expect(screen.queryByText("Opening")).toBeNull();
      expect(
        screen.getByRole("heading", { name: "2027-02-28 · Planned" }),
      ).toBeTruthy();
      expect(screen.getByRole("heading", { name: "Rent" })).toBeTruthy();
      const card = (label: string) =>
        within(screen.getByText(label).closest(".summary-card")!);
      expect(card("Total income").getByText("CZK 100.00")).toBeTruthy();
      expect(
        card("Total expenses").getByText(
          hasRate ? "CZK 20.00" : "Missing rates: EUR → CZK",
        ),
      ).toBeTruthy();
      expect(
        card("Month-end balance").getByText(
          hasRate ? "CZK 1,180.00" : "Missing rates: EUR → CZK",
        ),
      ).toBeTruthy();
    },
  );

  it("adds a series from the scheduled transactions shortcut", async () => {
    window.history.pushState({}, "", "/transactions/new?scheduled=1");
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => ({
      ok: true,
      json: async () =>
        options?.method === "POST" ? { id: "created" } : initial,
    }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderApp();
    expect(
      await screen.findByRole("heading", { name: "Add a transaction" }),
    ).toBeTruthy();
    expect(screen.queryByText("Daily budget balance")).toBeNull();
    await user.type(screen.getByLabelText("Name"), "Rent");
    await user.type(screen.getByLabelText("Amount"), "100.25");
    expect((screen.getByLabelText("Repeat") as HTMLSelectElement).value).toBe(
      "monthly",
    );
    await user.click(screen.getByRole("button", { name: /add transaction/i }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        ([, options]) => options?.method === "POST",
      );
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
        name: "Rent",
        amount: "100.25",
        frequency: "monthly",
        date: "2026-01-20",
      });
    });
    expect(await screen.findByText(/transaction added/i)).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "View scheduled transactions" })
        .getAttribute("href"),
    ).toBe("/transactions/scheduled");
  });

  it("updates currency settings from the standalone Preferences page", async () => {
    window.history.pushState({}, "", "/preferences");
    let baseCurrency = "CZK";
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === "/api/settings/base" && options?.method === "PUT") {
        baseCurrency = JSON.parse(String(options.body)).currency;
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({ ...initial, baseCurrency }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderApp();
    expect(
      await screen.findByRole("heading", { name: "Preferences" }),
    ).toBeTruthy();
    expect(screen.queryByText("Daily budget balance")).toBeNull();
    const currency = screen.getByLabelText("Base currency") as HTMLInputElement;
    await user.clear(currency);
    await user.type(currency, "usd");
    await user.click(screen.getByRole("button", { name: "Update base" }));
    await waitFor(() =>
      expect(
        (screen.getByLabelText("Base currency") as HTMLInputElement).value,
      ).toBe("USD"),
    );
  });

  it("groups transactions by date and only shows currency codes for non-default currencies", async () => {
    window.history.pushState({}, "", "/transactions");
    const entry = {
      direction: "expense",
      amount: "20",
      currency: "EUR",
      frequency: null,
      endDate: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ...initial,
          baseCurrency: "EUR",
          transactions: [
            { ...entry, id: "1", name: "Rent", date: "2026-02-01" },
            { ...entry, id: "2", name: "Coffee", date: "2026-01-20" },
            {
              ...entry,
              id: "3",
              name: "Groceries",
              currency: "USD",
              date: "2026-01-20",
            },
            {
              ...entry,
              id: "series",
              name: "Coffee subscription",
              date: "2026-01-20",
              frequency: "monthly",
            },
          ],
        }),
      })),
    );
    renderApp();
    const today = await screen.findByRole("heading", {
      name: "2026-01-20 · Today",
    });
    const futureDate = screen.getByRole("heading", {
      name: "2026-02-01 · Planned",
    });
    const coffee = screen.getByText("Coffee").closest("article")!;
    const groceries = screen.getByText("Groceries").closest("article")!;
    const future = screen.getByText("Rent").closest("article")!;
    expect(Array.from(today.parentElement!.children)).toEqual([
      today,
      coffee,
      groceries,
      futureDate,
      future,
    ]);
    expect(coffee.hasAttribute("data-future-payment")).toBe(false);
    expect(future.hasAttribute("data-future-payment")).toBe(true);
    expect(
      within(coffee).getByRole("heading", { name: "Coffee" })
        .nextElementSibling,
    ).toBe(within(coffee).getByText("−20.00"));
    expect(within(groceries).getByText("−USD 20.00")).toBeTruthy();
    expect(screen.queryByText("Coffee subscription")).toBeNull();
    expect(screen.queryByText("Manage scheduled payments")).toBeNull();
  });

  it("opens an upcoming payment's template from the ledger", async () => {
    window.history.pushState({}, "", "/transactions");
    const template = {
      id: "series-id",
      name: "Hypoteka",
      direction: "expense",
      amount: "100",
      currency: "CZK",
      date: "2025-01-01",
      frequency: "daily",
      endDate: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ...initial,
          transactions: [
            template,
            { ...template, id: "posted", frequency: null, date: initial.today },
          ],
          occurrences: { [template.id]: ["2026-01-21"] },
        }),
      })),
    );
    renderApp();

    await screen.findByRole("heading", { name: "2026-01-20 · Today" });
    const rows = screen.getAllByRole("article");
    expect(rows).toHaveLength(2);
    const [posted, future] = rows;
    expect(future.hasAttribute("data-future-payment")).toBe(true);
    expect(within(future).queryByRole("button", { name: "Delete" })).toBeNull();
    const edit = within(posted).getByRole("button", { name: "View / edit" });
    const remove = within(posted).getByRole("button", { name: "Delete" });
    expect(edit.nextElementSibling).toBe(remove);
    expect(edit.textContent).toBe("");
    expect(remove.textContent).toBe("");
    await userEvent.click(
      within(future).getByRole("button", { name: "View template" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Hypoteka" });
    expect(within(dialog).getByText("SCHEDULED TRANSACTION")).toBeTruthy();
    expect(window.location.pathname).toBe("/transactions");
  });

  it("edits a transaction in a modal without leaving the selected dashboard month", async () => {
    let transaction = {
      id: "rent",
      name: "Rent",
      direction: "expense",
      amount: "20",
      currency: "CZK",
      date: "2026-02-01",
      frequency: null,
      endDate: null,
    };
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === "PUT" && url === "/api/transactions/rent") {
        const fields = JSON.parse(String(options.body));
        if (fields.name === "Invalid rent") {
          return {
            ok: false,
            json: async () => ({ error: "Could not save rent" }),
          };
        }
        transaction = { ...transaction, ...fields };
        return { ok: true, json: async () => transaction };
      }
      return {
        ok: true,
        json: async () => ({ ...initial, transactions: [transaction] }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole("tab", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "View / edit" }));
    const dialog = within(screen.getByRole("dialog", { name: "Rent" }));
    const name = dialog.getByLabelText("Name");
    expect(name.matches(":disabled")).toBe(true);
    await user.click(dialog.getByRole("button", { name: "Unlock editing" }));
    await user.clear(name);
    await user.type(name, "Invalid rent");
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    expect((await dialog.findByRole("alert")).textContent).toBe(
      "Could not save rent",
    );
    await user.clear(name);
    await user.type(name, "Updated rent");
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    const updated = within(
      await screen.findByRole("dialog", { name: "Updated rent" }),
    );
    await updated.findByRole("button", { name: "Unlock editing" });
    await user.click(updated.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.pathname).toBe("/");
    expect(
      within(screen.getByRole("tabpanel", { name: "Next month" })).getByRole(
        "heading",
        { name: "Updated rent" },
      ),
    ).toBeTruthy();
  });

  it("shows missing rates instead of a partial balance", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ...initial,
          transactions: [
            {
              id: "missing-rate",
              name: "Unconverted income",
              direction: "income",
              amount: "100",
              currency: "EUR",
              date: "2026-01-01",
              frequency: null,
              endDate: null,
            },
          ],
          actual: { balance: null, missingCurrencies: ["EUR"] },
          forecast: initial.forecast.map((point) => ({
            ...point,
            balance: null,
            missingCurrencies: ["EUR"],
          })),
        }),
      })),
    );
    renderApp();
    expect(
      await screen.findByText(/some balances are unavailable/i),
    ).toBeTruthy();
    expect(screen.getAllByText("Rate needed").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByText("View daily balances"));
    expect(screen.getAllByText("Missing EUR rate")).toHaveLength(31);
  });

  it("shows future schedules without ledger highlighting and lets users skip a payment", async () => {
    window.history.pushState({}, "", "/transactions/scheduled");
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => ({
      ok: true,
      json: async () =>
        options?.method === "POST"
          ? { ok: true }
          : {
              ...initial,
              transactions: [
                {
                  id: "series-id",
                  name: "Rent",
                  direction: "expense",
                  amount: "100",
                  currency: "CZK",
                  date: "2026-02-15",
                  frequency: "monthly",
                  endDate: null,
                },
                {
                  id: "one-time-id",
                  name: "Groceries",
                  direction: "expense",
                  amount: "20",
                  currency: "CZK",
                  date: "2026-01-16",
                  frequency: null,
                  endDate: null,
                },
              ],
              occurrences: { "series-id": ["2026-02-15"] },
            },
    }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    const user = userEvent.setup();
    renderApp();
    expect(
      await screen.findByRole("heading", { name: "Scheduled transactions" }),
    ).toBeTruthy();
    const row = screen.getByRole("article");
    expect(
      within(row).getByText("Repeats monthly from 2026-02-15"),
    ).toBeTruthy();
    expect(row.closest("[data-future-payment]")).toBeNull();
    expect(screen.queryByText("Groceries")).toBeNull();
    expect(
      screen
        .getByRole("link", { name: /add scheduled transaction/i })
        .getAttribute("href"),
    ).toBe("/transactions/new?scheduled=1");
    await user.click(screen.getByRole("button", { name: "View / edit" }));
    const dialog = within(screen.getByRole("dialog", { name: "Rent" }));
    expect(dialog.getByText("SCHEDULED TRANSACTION")).toBeTruthy();
    await user.click(dialog.getByRole("button", { name: "Close" }));
    expect(window.location.pathname).toBe("/transactions/scheduled");
    await user.click(screen.getByText("Manage scheduled payments"));
    await user.click(
      screen.getByText("Upcoming payments in forecast window (1)"),
    );
    expect(
      screen.getByText("2026-02-15").closest("[data-future-payment]"),
    ).toBeNull();
    await user.click(
      screen.getAllByRole("button", { name: "Skip payment" })[0],
    );
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        ([, options]) => options?.method === "POST",
      );
      expect(post?.[0]).toBe("/api/transactions/series-id/skip");
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({
        date: "2026-02-15",
      });
    });
  });

  it.each([null, "monthly"])(
    "keeps %s transactions locked until editing is unlocked",
    async (frequency) => {
      window.history.pushState({}, "", "/transactions/series-id");
      const transaction = {
        id: "series-id",
        name: "Rent",
        direction: "expense",
        amount: "100",
        currency: "CZK",
        date: "2026-01-15",
        frequency,
        endDate: null,
      };
      const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => ({
        ok: true,
        json: async () =>
          options?.method === "PUT"
            ? transaction
            : {
                ...initial,
                transactions: [transaction],
                occurrences: { "series-id": ["2026-02-15"] },
              },
      }));
      vi.stubGlobal("fetch", fetchMock);
      const user = userEvent.setup();
      renderApp();
      const name = (await screen.findByLabelText("Name")) as HTMLInputElement;
      expect(name.matches(":disabled")).toBe(true);
      expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
      await user.click(screen.getByRole("button", { name: "Unlock editing" }));
      expect(name.matches(":disabled")).toBe(false);
      await user.clear(name);
      await user.type(name, "Updated rent");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await waitFor(() => {
        const put = fetchMock.mock.calls.find(
          ([, options]) => options?.method === "PUT",
        );
        expect(put?.[0]).toBe("/api/transactions/series-id");
        expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({
          name: "Updated rent",
          frequency,
        });
      });
      expect(
        await screen.findByRole("button", { name: "Unlock editing" }),
      ).toBeTruthy();
    },
  );

  it("allows skipping a future scheduled date beyond the forecast from template details", async () => {
    window.history.pushState({}, "", "/transactions/series-id");
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => ({
      ok: true,
      json: async () =>
        options?.method === "POST"
          ? { ok: true }
          : {
              ...initial,
              transactions: [
                {
                  id: "series-id",
                  name: "Rent",
                  direction: "expense",
                  amount: "100",
                  currency: "CZK",
                  date: "2025-01-01",
                  frequency: "daily",
                  endDate: null,
                },
              ],
            },
    }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByText("Manage scheduled payments"));
    expect(
      screen
        .getByRole("link", { name: /back to scheduled transactions/i })
        .getAttribute("href"),
    ).toBe("/transactions/scheduled");
    const date = screen.getByLabelText("Scheduled date");
    const skip = screen.getByRole("button", { name: "Skip payment" });
    fireEvent.change(date, { target: { value: "2026-01-20" } });
    expect(skip.matches(":disabled")).toBe(true);
    fireEvent.change(date, {
      target: { value: "2027-01-02" },
    });
    await user.click(skip);
    await waitFor(() => {
      const posts = fetchMock.mock.calls.filter(
        ([, options]) => options?.method === "POST",
      );
      expect(
        posts.map(([url, options]) => [
          url,
          JSON.parse(String(options?.body)).date,
        ]),
      ).toEqual([["/api/transactions/series-id/skip", "2027-01-02"]]);
    });
  });
});
