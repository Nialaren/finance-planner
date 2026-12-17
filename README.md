# Finance planner

A local budgeting application with a React web interface, a console interface, financial calculations, and SQLite persistence.

## Setup

Requires Node.js 22 or newer and pnpm 10.

1. Run `pnpm install`.
2. Copy `.env.example` to `.env` and fill in `DATABASE_PATH` with the desired SQLite file path, for example `./finance-planner.sqlite`. The app uses `dotenv` to load `.env`; an existing environment variable takes precedence. Do not commit `.env` or database files.
3. Run `pnpm db:migrate` to create the database and apply its migrations.
4. Run `pnpm dev` and open **http://127.0.0.1:5173/**. Press Ctrl+C to stop the development servers.

The migration command is safe to rerun: it applies only migrations not already recorded. Budget commands also apply pending migrations automatically. There is no MySQL connection yet. The local database contains private financial data; store it in a trusted location and back it up separately.

To add a migration, create a versioned module under `src/infrastructure/migrations`, implement its `up` function, and append it to the ordered `migrations` array in `index.ts`. Versions must be positive, unique, and strictly increasing. Never change an already applied migration; add a new one instead. Pending migrations run together in a transaction, and an incompatible migration history stops execution. Back up existing data before schema changes.

## Web application

The dashboard shows your balance through today, a daily balance chart with selectable 30-day, 3-month, 6-month, and 1-year ranges, and a 12-month forecast. Hover over the chart line to see the balance on a specific date. Add income, expenses, and an opening balance using the transaction form. Use **View / edit** to open a transaction or scheduled template in a dialog without leaving the list. Fields and transaction-specific rates are locked until **Unlock editing** is selected. Transaction field changes require **Save changes**; rate overrides save immediately.

Below the forecast, the dashboard opens on **Current month** and shows its totals and transactions. Use **Next month** or **Choose month** to switch in place, or open **All transactions** for the full ledger. Each month shows its income and expenses in the base currency and its closing balance, including any balance carried forward. Open and future months include planned transactions; saved actual balances can adjust the closing balance without changing the income or expense totals.

Use **Actual budget balance** to save the real balance as of today or an earlier date. The application compares it with known transactions and carries the difference as an unknown adjustment into current and projected balances. Adding a later observation makes it authoritative, while another observation on the same date replaces the original. The adjustment is recalculated automatically when transactions or rates change and is intentionally kept separate from transactions for later categorization.

Use **Balance on a date** to preview a balance on any selected date, including dates outside the chart window. Past and current dates show recorded transactions; future dates also include planned occurrences. The latest applicable actual balance and its unknown adjustment are included. Missing exchange rates are shown instead of a partial total. **Save date** stores the selection in the local database; **Use today** clears the saved date.

Recurring entries are templates. On each due date in `Europe/Prague`, Finance Planner adds a separate editable transaction to the ledger. This does not initiate a bank payment. The local server checks on startup and every minute; if it was offline, the next startup or budget command catches up missed dates. New templates start from their chosen start date, including backdated dates. Only future dates appear as scheduled in the forecast.

Posted transactions copy the template's details and rate overrides; global rates still revalue history. Editing or deleting the template leaves posted transactions alone, and deleting a posted transaction won't recreate it. In **Scheduled transactions**, use **Manage scheduled payments** to skip an individual future date. Existing templates start automatic posting on upgrade day: earlier dates are not backfilled, and existing transactions are unchanged.

Use currency settings to select the base currency and define global rates.

The development server uses ports 5173 (Vite) and 3001 (local API). Both listen on `127.0.0.1`. For a production build, run `pnpm build` followed by `pnpm start` and open **http://127.0.0.1:3001/**. This is a local, single-user application without authentication; do not expose it to the internet.

## Console

Run `pnpm budget help` for all commands.

Create a one-time transaction:

```sh
pnpm budget add '{"name":"Opening balance","direction":"income","amount":"10000","currency":"CZK","date":"2026-01-01","frequency":null,"endDate":null}'
```

For a recurring template, use `daily`, `weekly`, `monthly`, or `yearly` as `frequency`; `endDate` is either `null` or an inclusive date. Use `pnpm budget list` to find IDs. `skip <id> <date>` skips a future scheduled payment. `delete <id>` removes the template but preserves posted transactions. `edit <id> '<json>'` replaces a transaction or template's editable fields.

Set a global rate with `pnpm budget rate EUR CZK 25`, or set a transaction-specific override with `pnpm budget override <id> CZK 24.5`. Rates are units of target currency per unit of source currency. `pnpm budget base USD` changes the base currency; missing rates are not guessed.

`pnpm budget forecast` prints 12 month-end balances, including three previous months, the current month, and eight future months. Current and future month-end figures are projections, not confirmed account balances. A `null` balance identifies missing conversion rates via `missingCurrencies`. An optional `YYYY-MM-DD` argument anchors the forecast window; it does not change which payments post, which always uses the current date in `Europe/Prague`.

`pnpm budget actual <amount> [YYYY-MM-DD] [currency]` saves an actual balance observation; the date defaults to today and the currency to the configured base currency. `pnpm budget actuals` lists saved observations. The amount may be zero or negative.

Amounts and rates accept positive decimal strings with up to 18 digits before the decimal point and 12 after it. Currency codes currently receive three-uppercase-letter format validation only. Global rates revalue history; see [APPLICATION_DRAFT.md](APPLICATION_DRAFT.md) for calculation assumptions.

## Development

- `pnpm test`: domain, SQLite, migration, web API, and React UI tests
- `pnpm db:migrate`: create the configured SQLite database and apply pending migrations
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`: static checks
- `pnpm dev`: start the API and Vite development servers
- `pnpm build`: type-check and build the web application and Node.js entry points
- `pnpm start`: serve the production web build and API locally
- `node dist/cli.js help`: run the built console application

The web app uses React, Vite, Tailwind, TanStack Query, and a small Node.js HTTP adapter. See the [React view codebase map](docs/react-view.md) for routes, component responsibilities, and data flow.

The domain and repository interfaces do not depend on SQLite or either interface. SQLite-specific migrations and Kysely code live in infrastructure so a MySQL adapter can be added later. See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for remaining work.
