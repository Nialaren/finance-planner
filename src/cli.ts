import { z } from "zod";
import { todayInPrague } from "./application/clock";
import {
  actualBalanceInputSchema,
  forecast,
  transactionInputSchema,
} from "./domain/transactions";
import { loadConfig } from "./infrastructure/config";
import { openSqlite } from "./infrastructure/sqlite";

const help = `Finance planner (SQLite)

Usage: pnpm budget <command> [arguments]
  add '<json>'                  Add a transaction
  list                          List transactions
  edit <id> '<json>'            Replace transaction or template fields
  delete <id>                   Delete a transaction or recurring template
  skip <id> <YYYY-MM-DD>        Skip one future scheduled payment
  actual <amount> [date] [currency]
                                Save the actual balance and reconcile unknowns
  actuals                        List saved actual balances
  base [currency]               Show or set base currency
  rate <source> <target> <rate> Set a global exchange rate
  override <id> <target> <rate> Set a transaction-specific rate
  forecast [YYYY-MM-DD]         Show 12 monthly balances

Example:
  pnpm budget add '{"name":"Salary","direction":"income","amount":"40000","currency":"CZK","date":"2026-01-15","frequency":"monthly","endDate":null}'
`;

async function main(args: string[]) {
  const [command, ...values] = args;
  if (!command || command === "help" || command === "--help") {
    console.log(help);
    return;
  }
  const repository = await openSqlite(loadConfig().DATABASE_PATH);
  try {
    const currentDate = todayInPrague();
    await repository.postScheduledTransactions(currentDate);
    switch (command) {
      case "add": {
        const [json] = z.tuple([z.string()]).parse(values);
        const transaction = transactionInputSchema.parse(JSON.parse(json));
        const added = await repository.addTransaction(transaction);
        if (added.frequency)
          await repository.postScheduledTransactions(currentDate);
        console.log(JSON.stringify(added, null, 2));
        break;
      }
      case "list":
        z.tuple([]).parse(values);
        console.log(
          JSON.stringify(await repository.listTransactions(), null, 2),
        );
        break;
      case "edit": {
        const [id, json] = z
          .tuple([z.string().uuid(), z.string()])
          .parse(values);
        const updated = await repository.updateTransaction(
          id,
          transactionInputSchema.parse(JSON.parse(json)),
        );
        if (!updated) throw new Error("Transaction not found");
        console.log(JSON.stringify(updated, null, 2));
        break;
      }
      case "delete": {
        const [id] = z.tuple([z.string().uuid()]).parse(values);
        if (!(await repository.deleteTransaction(id)))
          throw new Error("Transaction not found");
        console.log("Transaction deleted");
        break;
      }
      case "skip": {
        const [id, date] = z
          .tuple([z.string().uuid(), z.string()])
          .parse(values);
        await repository.skipOccurrence(id, date, currentDate);
        console.log("Scheduled payment skipped");
        break;
      }
      case "base": {
        const [currency] = z.tuple([z.string().optional()]).parse(values);
        if (currency) await repository.setBaseCurrency(currency);
        console.log(await repository.getBaseCurrency());
        break;
      }
      case "rate": {
        const [source, target, rate] = z
          .tuple([z.string(), z.string(), z.string()])
          .parse(values);
        await repository.setRate({ source, target, rate });
        console.log("Rate saved");
        break;
      }
      case "override": {
        const [id, target, rate] = z
          .tuple([z.string().uuid(), z.string(), z.string()])
          .parse(values);
        const transaction = (await repository.listTransactions()).find(
          (item) => item.id === id,
        );
        if (!transaction) throw new Error("Transaction not found");
        await repository.setOverride({
          transactionId: id,
          source: transaction.currency,
          target,
          rate,
        });
        console.log("Override saved");
        break;
      }
      case "actual": {
        const [amount, date = currentDate, currency] = z
          .tuple([z.string(), z.string().optional(), z.string().optional()])
          .parse(values);
        if (date > currentDate) {
          throw new Error("Actual balance dates cannot be in the future");
        }
        const actualBalance = await repository.setActualBalance(
          actualBalanceInputSchema.parse({
            amount,
            date,
            currency: currency ?? (await repository.getBaseCurrency()),
          }),
        );
        console.log(JSON.stringify(actualBalance, null, 2));
        break;
      }
      case "actuals":
        z.tuple([]).parse(values);
        console.log(
          JSON.stringify(await repository.listActualBalances(), null, 2),
        );
        break;
      case "forecast": {
        const [today] = z.tuple([z.string().optional()]).parse(values);
        const result = forecast(
          await repository.listTransactions(),
          await repository.listExceptions(),
          await repository.getBaseCurrency(),
          await repository.listRates(),
          await repository.listOverrides(),
          today ?? currentDate,
          await repository.listScheduleProgress(),
          await repository.listActualBalances(),
        );
        console.log(JSON.stringify(result, null, 2));
        break;
      }
      default:
        throw new Error(
          `Unknown command: ${command}. Run 'pnpm budget help' for usage.`,
        );
    }
  } finally {
    await repository.close();
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Unexpected error");
  process.exitCode = 1;
});
