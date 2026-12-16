import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { z, ZodError } from "zod";
import { budgetSnapshot } from "./application/budget";
import { todayInPrague } from "./application/clock";
import { InputError } from "./application/errors";
import type { BudgetRepository } from "./application/repository";
import {
  actualBalanceInputSchema,
  currencySchema,
  dateSchema,
  decimalSchema,
  transactionInputSchema,
} from "./domain/transactions";

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
}

async function body(req: IncomingMessage): Promise<unknown> {
  if (
    !req.headers["content-type"]?.toLowerCase().startsWith("application/json")
  ) {
    throw new HttpError(415, "Content-Type must be application/json");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > 65_536) throw new HttpError(413, "Request body is too large");
    chunks.push(bytes);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
}

function checkLocalRequest(req: IncomingMessage) {
  let host: URL;
  try {
    host = new URL(`http://${req.headers.host}`);
  } catch {
    throw new HttpError(403, "Invalid host");
  }
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host.hostname)) {
    throw new HttpError(403, "Only local access is supported");
  }
  if (req.headers.origin) {
    let origin: URL;
    try {
      origin = new URL(req.headers.origin);
    } catch {
      throw new HttpError(403, "Invalid origin");
    }
    if (
      origin.protocol !== "http:" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
      !["5173", host.port].includes(origin.port)
    ) {
      throw new HttpError(403, "Origin is not allowed");
    }
  }
}

export function createWebHandler(
  repository: BudgetRepository,
  options: { today?: () => string; staticDir?: string } = {},
) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      checkLocalRequest(req);
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      const method = req.method ?? "GET";
      const today = () => options.today?.() ?? todayInPrague();

      if (path === "/api/budget" && method === "GET") {
        return send(res, 200, await budgetSnapshot(repository, today()));
      }
      if (path === "/api/transactions" && method === "POST") {
        const transaction = await repository.addTransaction(
          transactionInputSchema.parse(await body(req)),
        );
        if (transaction.frequency)
          await repository.postScheduledTransactions(today());
        return send(res, 201, transaction);
      }
      if (path === "/api/settings/base" && method === "PUT") {
        const { currency } = z
          .object({ currency: currencySchema })
          .parse(await body(req));
        await repository.setBaseCurrency(currency);
        return send(res, 200, { ok: true });
      }
      if (path === "/api/settings/dashboard" && method === "PUT") {
        const { balanceDate } = z
          .object({ balanceDate: dateSchema.nullable() })
          .parse(await body(req));
        await repository.setDashboardBalanceDate(balanceDate);
        return send(res, 200, { ok: true });
      }
      if (path === "/api/actual-balances" && method === "PUT") {
        const input = actualBalanceInputSchema.parse(await body(req));
        if (input.date > today()) {
          throw new InputError("Actual balance dates cannot be in the future");
        }
        return send(res, 200, await repository.setActualBalance(input));
      }
      const actualBalanceMatch =
        /^\/api\/actual-balances\/(\d{4}-\d{2}-\d{2})$/.exec(path);
      if (actualBalanceMatch && method === "DELETE") {
        const date = dateSchema.parse(actualBalanceMatch[1]);
        if (!(await repository.deleteActualBalance(date))) {
          throw new HttpError(404, "Actual balance not found");
        }
        return send(res, 200, { ok: true });
      }
      if (path === "/api/rates" && method === "PUT") {
        const rate = z
          .object({
            source: currencySchema,
            target: currencySchema,
            rate: decimalSchema,
          })
          .parse(await body(req));
        if (rate.source === rate.target)
          throw new HttpError(400, "Rate currencies must differ");
        await repository.setRate(rate);
        return send(res, 200, { ok: true });
      }
      const match = /^\/api\/transactions\/([^/]+)(?:\/(skip|override))?$/.exec(
        path,
      );
      if (match) {
        const id = z.string().uuid().parse(match[1]);
        const currentDate = today();
        await repository.postScheduledTransactions(currentDate);
        const transaction = (await repository.listTransactions()).find(
          (item) => item.id === id,
        );
        if (!transaction) throw new HttpError(404, "Transaction not found");
        if (!match[2] && method === "DELETE") {
          await repository.deleteTransaction(id);
          return send(res, 200, { ok: true });
        }
        if (!match[2] && method === "PUT") {
          const updated = await repository.updateTransaction(
            id,
            transactionInputSchema.parse(await body(req)),
          );
          return send(res, 200, updated);
        }
        if (match[2] === "skip" && method === "POST") {
          const { date } = z
            .object({ date: dateSchema })
            .parse(await body(req));
          await repository.skipOccurrence(id, date, currentDate);
          return send(res, 200, { ok: true });
        }
        if (match[2] === "override" && method === "PUT") {
          const { target, rate } = z
            .object({ target: currencySchema, rate: decimalSchema })
            .parse(await body(req));
          if (transaction.currency === target)
            throw new HttpError(400, "Rate currencies must differ");
          await repository.setOverride({
            transactionId: id,
            source: transaction.currency,
            target,
            rate,
          });
          return send(res, 200, { ok: true });
        }
        if (match[2] === "override" && method === "DELETE") {
          const { target } = z
            .object({ target: currencySchema })
            .parse(await body(req));
          await repository.deleteOverride(id, transaction.currency, target);
          return send(res, 200, { ok: true });
        }
      }
      if (path.startsWith("/api/"))
        throw new HttpError(404, "API endpoint not found");

      if (method === "GET" && options.staticDir) {
        const root = resolve(options.staticDir);
        const filename =
          path === "/" ||
          /^\/preferences\/?$/.test(path) ||
          /^\/transactions(?:\/(?:new|month|scheduled|recurring|[0-9a-f-]{36}))?\/?$/i.test(
            path,
          )
            ? "index.html"
            : decodeURIComponent(path.slice(1));
        const file = resolve(root, filename);
        if (!file.startsWith(`${root}${sep}`))
          throw new HttpError(404, "Not found");
        try {
          const content = await readFile(file);
          const types: Record<string, string> = {
            ".html": "text/html; charset=utf-8",
            ".js": "text/javascript; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".svg": "image/svg+xml",
          };
          res.writeHead(200, {
            "Content-Type": types[extname(file)] ?? "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
          });
          return res.end(content);
        } catch {
          throw new HttpError(404, "Not found");
        }
      }
      throw new HttpError(404, "Not found");
    } catch (error) {
      if (error instanceof HttpError)
        return send(res, error.status, { error: error.message });
      if (error instanceof InputError)
        return send(res, 400, { error: error.message });
      if (error instanceof ZodError)
        return send(res, 400, {
          error: error.issues.map((issue) => issue.message).join("; "),
        });
      console.error("Web request failed", error);
      return send(res, 500, { error: "An unexpected server error occurred" });
    }
  };
}
