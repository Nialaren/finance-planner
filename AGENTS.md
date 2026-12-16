# Finance Planner

Finance Planner is a local, single-user budgeting application. It has a React web UI and a CLI for recording transactions, managing recurring payments and exchange rates, and forecasting balances. Both interfaces use the same domain rules and SQLite database. The web app has no authentication and is intended for loopback use only.

## Codebase

- [`src/domain`](src/domain): Transaction validation, recurrence, currency conversion, and balance calculations. Keep this layer independent of React, HTTP, and SQLite.
- [`src/application`](src/application): Budget snapshot, repository and clock interfaces, and application errors.
- [`src/infrastructure`](src/infrastructure): Environment configuration, the Kysely and `better-sqlite3` adapter, and versioned migrations.
- [`src/web`](src/web): React pages and reusable components. Vite builds the client; TanStack Query fetches and refreshes the budget snapshot. See the [React view codebase map](docs/react-view.md) for routes and component responsibilities.
- [`src/web-api.ts`](src/web-api.ts), [`src/server.ts`](src/server.ts), and [`src/cli.ts`](src/cli.ts): HTTP adapter, local server entry point, and CLI entry point.
- [`tests`](tests): Domain, persistence, migration, HTTP API, and React UI tests.

## Development

Use Node.js 22+ and pnpm 10. Follow the [README](README.md) to configure `DATABASE_PATH` in `.env`, migrate the database with `pnpm db:migrate`, and start the API and Vite with `pnpm dev`. Do not commit `.env` or database files.

- `pnpm test` runs the Vitest suite. To target web UI flows, run `pnpm test tests/web-ui.test.tsx`.
- `pnpm typecheck` and `pnpm lint` run static checks. Use `pnpm exec prettier --check <paths>` to verify formatting on changed files.
- `pnpm build` type-checks and builds the browser bundle and Node.js entry points.

## Conventions and invariants

- Follow the repository's [TypeScript](.github/instructions/typescript.instructions.md), [TSX](.github/instructions/tsx.instructions.md), and [class name](.github/instructions/classname-formatting.instructions.md) rules. Use one default-exported `React.FC` per component file, avoid nested ternaries, and use `as const` objects rather than TypeScript enums.
- Preserve decimal strings at API and database boundaries and use decimal arithmetic for financial calculations. Never present a partial balance as complete when exchange rates are missing.
- Treat recurring entries as templates. Accounted occurrences are separate transactions; editing or deleting a template must not rewrite them.
- Add a new versioned migration for schema changes rather than editing an applied migration. Register it in [`src/infrastructure/migrations/index.ts`](src/infrastructure/migrations/index.ts).
