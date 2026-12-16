# Budget planner: application draft

Status: proposal for implementation. Decisions marked as open should be confirmed before the relevant work begins.

For the implemented frontend, see the [React view codebase map](docs/react-view.md).

## Purpose and scope

Help a user record income and expenses, plan recurring and one-time transactions, and explore how those transactions could affect their future balance. The application is a planning tool: it does not initiate payments, connect to bank accounts, or guarantee future savings.

The initial version targets a single user and a local SQLite database. Persistence must be replaceable with a MySQL adapter later; MySQL connection details will be supplied when needed. Configure the SQLite file path through an environment variable and keep local database files out of version control. Authentication, multiple users, automated exchange-rate feeds, and deployment are outside the initial scope unless explicitly added.

## User experience

- Add a named income or expense with a positive amount, currency, and date in the past or future.
- Make a transaction one-time or recurring. A recurring transaction has a start date, frequency, and optional end date.
- Treat recurring entries as templates. Post each due occurrence automatically as a separate editable transaction.
- Open every transaction or template on its own page, locked until the user unlocks editing.
- View transactions in chronological order and distinguish income, expense, and recurring occurrences.
- Delete a posted transaction or skip an upcoming occurrence. Deleting a recurring template preserves its posted transactions.
- Set a preferred base currency, initially Czech koruna (`CZK`).
- Define a global exchange rate for a currency pair or override it for an individual transaction. The user supplies rates; no external rate service is required.
- View a budget chart for 12 calendar months: the previous three months, the current month, and the next eight months. Clearly distinguish historical from projected values.
- Add an opening balance as a dated income or expense adjustment so it participates in the same calculations as other transactions.
- Save a dated actual balance and reconcile the difference between the observed and calculated balance as **Unknown**. The latest saved actual balance controls all subsequent balance calculations and forecasts; changing known transactions or rates automatically recalculates the unknown difference. A later enhancement can turn that difference into named transactions.

The initial interface is a React web application. A console interface may be added later without changing the domain rules.

## Budget and forecast rules

The following are proposed defaults to make the first implementation testable:

1. Income and expense use the same transaction model, with an explicit direction. Store a positive amount and apply its sign when calculating balances.
2. The actual balance is the sum of posted transactions on or before the date, converted to the current base currency. With no transactions, it is zero. Future template occurrences contribute only to projections.
3. Each chart point represents the balance at the end of its calendar month. The current month's point includes future scheduled transactions through month-end; it is therefore partly projected. Display actual-to-date and projected portions clearly rather than implying future transactions have occurred. Refresh the window as the calendar month changes.
4. Dates are calendar dates, not timestamps. Use one configured application time zone to determine today and the current month; propose `Europe/Prague` by default.
5. Initially support daily, weekly, monthly, and yearly recurrence, with an optional inclusive end date. Monthly and yearly occurrences retain the original day where possible; otherwise use the last day of the target month. Calculate each occurrence from the original start date, so a January 31 monthly series resumes on March 31 after February.
6. Recurring occurrences are generated from the template when due, not pre-created indefinitely. Each posting creates a separate transaction with copied details and transaction-specific rate overrides. The schedule's processed-through date advances even if a posting is later deleted. A skipped future occurrence is recorded as an exception. Editing or deleting the template does not alter or delete recorded transactions.
7. Forecasts are scenarios based on recorded transactions and current exchange rates, not predictions of investment returns or unrecorded spending. The chart shows balances, not a separate savings target.
8. Actual balances are dated observations, not calculated transactions. They must not be in the future and are unique by date. For any viewed date, the latest observation on or before that date anchors the balance: the observed value minus the known transaction balance on the observation date is treated as an unknown adjustment. The same adjustment is added to later known and projected balances. Editing or adding transactions and rates recalculates it, and saving another observation on the same date replaces the previous one.

Use exact decimal arithmetic for amounts and rates; do not use JavaScript floating-point arithmetic for financial calculations. Store validated canonical decimal strings in SQLite `TEXT` columns, not `REAL` or `NUMERIC` columns, to prevent SQLite's numeric affinity from losing precision. Perform financial calculations and numeric comparisons in the application, not with SQLite's text ordering or arithmetic. Validate supported ranges and round only for display according to the displayed currency's precision. Preserve full calculation precision when summing converted transactions.

## Currency conversion

- Represent currencies using ISO 4217 currency codes. The base currency is a user preference, initially `CZK`.
- A rate is a positive decimal expressed as **units of target currency per one unit of source currency**. For example, an `EUR` to `CZK` rate of `25` converts `10 EUR` to `250 CZK`. A transaction already in the base currency converts at `1`.
- A global rate is associated with a source and target currency. An optional transaction-specific rate for that same pair takes precedence over the global rate. A recurring-series override applies to its occurrences. There is no implicit inverse or cross-currency conversion.
- Global rates are current planning assumptions, not date-specific historical rates. Changing one recalculates both history and projections for transactions without an applicable override. A transaction-specific override remains fixed until changed or removed.
- Changing the base currency changes the conversion target; retain existing pair-specific rates and overrides for possible later use. The user must supply rates for the new target where needed.
- Never silently substitute `1`, omit transactions, or present a partial total as complete when a rate is missing. Identify the affected currencies or transactions, request the missing rates, and mark affected balances and chart points unavailable until they can be calculated.

## Architecture

Keep the domain and application logic independent of both web and console presentation:

```text
React web UI / optional future CLI
             |
    application use cases
             |
       domain rules
             |
repository and clock interfaces
             ^
SQLite adapter / system clock / other infrastructure
```

The domain owns transaction validation, recurrence, conversion, and balance calculations. Application use cases coordinate repositories and expose presentation-neutral inputs, outputs, and errors. Infrastructure implements persistence and time services. The web server adapts HTTP requests to use cases; React components render data and call the API. Neither domain nor application code imports React, browser APIs, HTTP framework types, or database-specific types.

Implement SQLite repositories behind the application repository interfaces and keep database setup and dialect-specific queries in infrastructure. Kysely provides SQLite and MySQL dialects, but changing dialects alone does not guarantee portability: review schema types, migrations, constraints, transactions, and queries when adding MySQL. A future adapter must preserve the same repository behavior and decimal precision, and be validated against the same persistence contract tests. Migrating existing SQLite data to MySQL is a separate future task.

Proposed technology:

| Area                    | Choice                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime and language    | Node.js, TypeScript, pnpm                                                                                                                       |
| Web framework and build | React, TanStack Start and Router, Vite                                                                                                          |
| Server communication    | Typed HTTP endpoints and TanStack Query for fetching, mutations, caching, and invalidation                                                      |
| Styling                 | Tailwind CSS                                                                                                                                    |
| Persistence             | SQLite with `better-sqlite3` and Kysely, behind repository interfaces, with versioned migrations; a MySQL dialect and driver can be added later |
| Decimal calculations    | A decimal arithmetic library such as `decimal.js`                                                                                               |
| Validation              | Zod at configuration and API boundaries, plus domain validation                                                                                 |
| Charts                  | A React-compatible chart library, selected during implementation for accessibility and maintenance                                              |
| Development             | ESLint, TypeScript, EditorConfig, Prettier, Vitest, React Testing Library, and suitable test utilities                                          |

Use TanStack Start as the proposed web framework, but keep its server functions/routes as thin adapters around application use cases. Evaluate TanStack Form or Table only if the actual forms or transaction list benefit; avoid adding libraries merely to increase the dependency count. Pin compatible dependency versions and commit the pnpm lockfile when implementation begins.

## Proposed data model

- **Transaction**: ID, name, direction, positive decimal amount, currency, calendar date, optional recurrence definition, and timestamps.
- **Recurrence definition**: frequency, start date, optional inclusive end date. A one-time transaction has no recurrence definition; its date is its occurrence date.
- **Occurrence exception**: template ID and occurrence date, uniquely identifying a skipped occurrence.
- **Schedule progress**: template ID and last processed date, with no reference to posted transactions.
- **Exchange rate**: source currency, target currency, positive decimal rate; unique per pair.
- **Transaction rate override**: transaction ID, source currency, target currency, positive decimal rate; unique per transaction and pair. For a recurring transaction, this applies to the series.
- **Settings**: preferred base currency and application time zone.
- **Actual balance**: calendar date, signed decimal amount, and currency. It is persisted as an observation; the unknown adjustment is derived at calculation time rather than stored.

Use database constraints and transactions where appropriate, and enable SQLite foreign-key enforcement on every connection. Validate decimal strings in the domain because text storage alone does not enforce numeric validity. Keep decimal values lossless across SQLite, server, and API boundaries. Define migrations and a documented local setup without committing database files or credentials.

## Quality and acceptance criteria

- Transactions can be created, edited after unlocking, and deleted for past and future dates. Due recurring occurrences post automatically, and future dates can be skipped individually. Deleting a template retains posted transactions.
- Income increases and expenses decrease the balance. Existing transactions before the displayed window contribute to the first month's balance.
- Global rates and applicable transaction overrides produce the documented conversions; a base-currency change and missing rates behave as described above.
- The chart displays exactly three past calendar months, the current month, and eight future months, including year boundaries and clear projected-state labeling.
- The user can save actual balances for today or the past, see the derived Unknown adjustment, and receive reconciled balances and forecasts. Recalculations preserve complete/missing-rate semantics and never present a partial balance as complete.
- Financial calculations, recurrence boundaries, exceptions, currency conversion, and forecast windows have deterministic automated tests, including month-end and leap-year cases.
- API and database integration tests cover persistence, validation, and deletion. UI tests cover key flows, errors, and accessible chart alternatives.
- Linting, type checking, tests, and a production build run through documented pnpm commands. The app starts only with valid configuration and reports actionable errors without exposing credentials.

## Open decisions

- Confirm recurrence frequencies and the month-end rule, and whether rescheduling an individual future payment belongs in a future release.
- Confirm whether global rates should revalue history or whether dated exchange-rate snapshots are required for accounting-style reporting.
- Confirm the default time zone, supported currencies and decimal/rate limits, and whether future-dated entries should be treated as planned rather than completed.
- Confirm whether the chart should show additional monthly income, expense, or savings metrics, and choose a chart library.
- Confirm deployment and access requirements before exposing this single-user application beyond a trusted environment.

## User story: actual balance reconciliation

**As a** budget owner,  
**I want to** enter the actual amount of money I have on a chosen date,  
**so that** unexplained gains or losses are retained as Unknown and my current balance and forecast remain aligned with reality.

Acceptance criteria:

1. The actual amount is a signed exact decimal, has a currency, and is dated today or earlier.
2. The latest observation on or before a viewed date is authoritative; multiple dates are retained and one entry per date is enforced.
3. Unknown equals observed balance minus the balance calculated from known transactions on the observation date.
4. Unknown participates in balances and forecasts from the observation date onward, while earlier dates remain unchanged.
5. Known transaction, recurrence, or exchange-rate changes automatically recompute Unknown.
6. Missing rates make the affected balance and Unknown result unavailable instead of returning a partial value.
7. The user can save and replace an observation through the web UI and CLI.
8. Unknown remains separate from transactions in this story, preserving a future workflow for converting it into named transactions.
