# Budget planner: implementation plan

This plan implements the proposal in [APPLICATION_DRAFT.md](APPLICATION_DRAFT.md). Checkboxes represent planned work, not completed features. Confirm the draft's open decisions before implementing the affected behavior.

The implementation provides console and React web interfaces, core calculations, and SQLite persistence. The web app uses Vite and a local Node.js HTTP adapter rather than the proposed TanStack Start; TanStack Query handles API communication.

## 1. Project foundation

- [ ] Confirm scope, recurrence and exchange-rate semantics, time zone, currency precision, and forecast presentation.
- [ ] Initialize a pnpm-managed Node.js/TypeScript project and select compatible versions of React, TanStack Start/Router/Query, and Vite.
- [ ] Configure Tailwind CSS, ESLint, Prettier, EditorConfig, TypeScript, and Vitest; add React Testing Library and test utilities as needed.
- [ ] Establish separate domain, application, infrastructure, and web modules with enforced dependency direction.
- [ ] Add pnpm commands for development, formatting checks, linting, type checking, tests, migrations, and production builds.
- [ ] Document prerequisites and SQLite file-path configuration; ignore local database files and defer MySQL connection details until needed.

## 2. Domain and application logic

- [ ] Define validated transaction, direction, currency, rate, recurrence, exception, and settings types using lossless decimal amounts.
- [ ] Implement daily, weekly, monthly, and yearly occurrence generation, inclusive end dates, anchored month-end behavior, and deleted-occurrence exceptions.
- [ ] Implement pair-specific global rates and transaction overrides, same-currency conversion, and explicit missing-rate errors.
- [ ] Implement calendar-date and configured-time-zone handling, including the 12-month rolling chart window.
- [ ] Implement cumulative balances from all prior transactions, monthly totals, and actual-to-date versus projected data.
- [ ] Define repository and clock interfaces and implement presentation-neutral use cases for transaction creation, listing, deletion, settings, rates, and forecasts.
- [ ] Add deterministic unit tests for signs, validation, decimal precision, recurrence and leap-year boundaries, deletion exceptions, conversion precedence, missing rates, and calendar/year transitions.

## 3. SQLite persistence and database portability

- [x] Configure the SQLite database file via a validated environment variable and enable foreign-key enforcement on every connection.
- [x] Create versioned SQLite migrations for transactions, recurrence exceptions, currency rates and overrides, and settings, with appropriate keys and constraints.
- [x] Implement SQLite repository adapters using `better-sqlite3` and Kysely; store validated canonical decimal strings as `TEXT` and avoid floating-point conversion or SQLite numeric arithmetic.
- [ ] Keep dialect-specific schema and queries in infrastructure and define reusable repository contract tests for any future MySQL adapter.
- [x] Implement atomic deletion of a series and its related records, and persistent deletion of a single occurrence.
- [ ] Add integration tests against an isolated SQLite database for migrations, exact decimal round trips, constraints, transactions, and deletion behavior; document how to run them.
- [ ] Document that adding MySQL later requires a driver, adapter, dialect-aware migrations, contract testing, and a separate data-migration strategy; do not implement it until needed.

## 4. Web application and API

See the [React view codebase map](docs/react-view.md) for the current routes, components, and their connection to the API.

- [x] Add a local Node.js HTTP adapter with boundary validation and safe, actionable error responses.
- [x] Connect React to the API with TanStack Query; invalidate affected transaction, rate, and forecast queries after mutations.
- [x] Build accessible forms to add past or future income and expenses, including one-time and recurring transactions.
- [x] Build the chronological transaction view with separate, confirmed actions for deleting an occurrence or an entire series.
- [x] Build settings for base currency, global pair rates, and transaction-specific overrides; explain how rate changes affect history and forecasts.
- [x] Render the 12-month budget chart, clearly identifying projected data and providing an accessible non-graphical alternative.
- [x] Display missing-rate and other validation errors without presenting incomplete balances as complete.
- [x] Add API and UI tests for key creation, deletion, conversion, missing-rate, settings, and chart flows.
- [x] Treat recurring entries as templates and post due dates automatically as separate transactions without rewriting history.
- [x] Provide locked-by-default edit pages for posted transactions and recurring templates.

## 5. Verification and handoff

- [ ] Run formatting checks, linting, type checking, focused and integration tests, and a production build; resolve failures caused by the implementation.
- [ ] Verify the app starts with valid local configuration and that transaction data survives a restart.
- [ ] Exercise the complete workflow: opening balance, past and future income and expenses, recurrence deletion, currency conversion, and the rolling forecast.
- [ ] Document setup, migration and test commands, configuration, calculation assumptions, and known limitations.
- [ ] Review deployment and access controls before making the single-user application available outside a trusted environment.
