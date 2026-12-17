# React view codebase map

The browser UI lives in [`src/web`](../src/web). Pages own route-specific layout and form state; shared components own smaller pieces of UI. Each component has its own `.tsx` file and a default export.

## Entry point and data flow

| Component                     | Responsibility                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`Root`](../src/web/main.tsx) | Wraps `App` in React Strict Mode and the TanStack Query provider. The entry module also loads the stylesheet and mounts React into `#root`.                                                          |
| [`App`](../src/web/App.tsx)   | Reads the browser path, selects a page, and handles loading, request errors, and missing transactions. Owns the budget query and passes the snapshot, mutation callback, and pending state to pages. |

`App` fetches `GET /api/budget` on mount and refreshes it every minute while active. Forms and buttons call the shared `action` callback; successful mutations invalidate the `["budget"]` query so views update from the server. Individual forms use the callback's success result to decide whether to reset or close. The [HTTP adapter](../src/web-api.ts) validates requests and calls the application layer, which assembles the [`BudgetSnapshot`](../src/application/budget.ts) from repository data and domain calculations.

## Pages by route

`App` matches paths directly, without a router library.

| Route                               | Page                                                                          | Responsibility                                                                                                                            |
| ----------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                 | [`DashboardPage`](../src/web/pages/DashboardPage.tsx)                         | Displays balance summaries, the date preview, and tabbed monthly details below the forecast.                                              |
| `/transactions`                     | [`TransactionsPage`](../src/web/pages/TransactionsPage.tsx)                   | Displays the full ledger of entered transactions and upcoming payments in the forecast window.                                            |
| `/transactions/month?month=YYYY-MM` | [`MonthlyTransactionsPage`](../src/web/pages/MonthlyTransactionsPage.tsx)     | Displays the selected month's entries, income, expenses, and closing balance, including months outside the forecast window.               |
| `/transactions/new`                 | [`AddTransactionPage`](../src/web/pages/AddTransactionPage.tsx)               | Creates one-time or scheduled transactions and shows a success link. The `?scheduled=1` shortcut starts the form with monthly recurrence. |
| `/transactions/scheduled`           | [`ScheduledTransactionsPage`](../src/web/pages/ScheduledTransactionsPage.tsx) | Lists and manages schedules independently of the ledger. The old `/transactions/recurring` URL still opens this view.                     |
| `/transactions/:id`                 | [`TransactionPage`](../src/web/pages/TransactionPage.tsx)                     | Shows a transaction or template with editing locked by default. Hosts field edits, rate overrides, and future schedule management.        |
| `/preferences`                      | [`PreferencesPage`](../src/web/pages/PreferencesPage.tsx)                     | Sets the base currency and adds or updates global source-to-target exchange rates.                                                        |

## Shared layouts and fields

| Component                                                          | Responsibility                                                                                            | Used by                                                        |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [`DetailPage`](../src/web/components/DetailPage.tsx)               | Wraps a standalone page and displays its back link to the dashboard, transaction list, or scheduled list. | Standalone pages                                               |
| [`TransactionFields`](../src/web/components/TransactionFields.tsx) | Renders name, direction, amount, currency, date, and recurrence fields for both creation and editing.     | `AddTransactionPage`, `TransactionPage`                        |
| [`CurrencyField`](../src/web/components/CurrencyField.tsx)         | Renders a labeled input with a three-letter currency-code constraint.                                     | `TransactionFields`, `PreferencesPage`, `TransactionOverrides` |

## Dashboard and transaction components

| Component                                                                              | Responsibility                                                                                                                                   | Used by                                             |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| [`BalanceSummary`](../src/web/components/BalanceSummary.tsx)                           | Renders one formatted balance card. The dashboard uses it for today, the current month-end, and the final forecast month.                        | `DashboardPage`                                     |
| [`DateBalancePreview`](../src/web/components/DateBalancePreview.tsx)                   | Calculates a selected date's balance from the snapshot using the shared domain logic. Reports missing rates and saves or clears the chosen date. | `DashboardPage`                                     |
| [`ActualBalanceReconciliation`](../src/web/components/ActualBalanceReconciliation.tsx) | Saves dated actual balance observations and displays the derived Unknown adjustment.                                                             | `DashboardPage`                                     |
| [`ForecastChart`](../src/web/components/ForecastChart.tsx)                             | Renders responsive daily balances with selectable ranges, hover details, and an expandable table with values and missing-rate details.           | `DashboardPage`                                     |
| [`MonthNavigation`](../src/web/components/MonthNavigation.tsx)                         | Links to the current month, next month, and all transactions, and provides a month picker.                                                       | `TransactionsPage`, `MonthlyTransactionsPage`       |
| [`MonthlyTransactionTabs`](../src/web/components/MonthlyTransactionTabs.tsx)           | Opens on the current month and switches the dashboard's monthly details in place.                                                                | `DashboardPage`                                     |
| [`MonthlyTransactionDetails`](../src/web/components/MonthlyTransactionDetails.tsx)     | Shows a selected month's totals and ledger entries.                                                                                              | `MonthlyTransactionTabs`, `MonthlyTransactionsPage` |
| [`TransactionList`](../src/web/components/TransactionList.tsx)                         | Groups the supplied transactions and upcoming scheduled payments by date.                                                                        | `TransactionsPage`, `MonthlyTransactionDetails`     |
| [`TransactionRow`](../src/web/components/TransactionRow.tsx)                           | Renders a ledger entry with its signed amount and actions, including opening transaction details in a dialog.                                    | `TransactionList`                                   |
| [`TransactionDialog`](../src/web/components/TransactionDialog.tsx)                     | Opens transaction details without navigating away and shows any save errors inside the dialog.                                                   | `App`                                               |
| [`TransactionDetails`](../src/web/components/TransactionDetails.tsx)                   | Shares the locked-by-default edit form, rate overrides, and schedule controls between the dialog and direct transaction route.                   | `TransactionDialog`, `TransactionPage`              |
| [`ScheduledTransactionRow`](../src/web/components/ScheduledTransactionRow.tsx)         | Renders a schedule with its recurrence and management actions, without highlighting by date.                                                     | `ScheduledTransactionsPage`                         |
| [`ManageOccurrences`](../src/web/components/ManageOccurrences.tsx)                     | Lists upcoming and skipped dates and lets the user skip individual future payments.                                                              | `ScheduledTransactionRow`, `TransactionPage`        |
| [`TransactionOverrides`](../src/web/components/TransactionOverrides.tsx)               | Lists transaction-specific exchange rates and allows immediate saves or removals while editing is unlocked.                                      | `TransactionPage`                                   |

## Supporting files

- [`budgetApi.ts`](../src/web/budgetApi.ts): JSON request helper and shared page props (`data`, `action`, `pending`).
- [`transactionFormData.ts`](../src/web/transactionFormData.ts): converts create and edit forms to the same API payload shape.
- [`format.ts`](../src/web/format.ts): formats money and months.
- [`style.css`](../src/web/style.css): shared layout and visual styles, including data-attribute variants.
- [`tests/web-ui.test.tsx`](../tests/web-ui.test.tsx): tests rendered pages and user flows against a mocked API; run with `pnpm test tests/web-ui.test.tsx`.
