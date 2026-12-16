import { createServer } from "node:http";
import { todayInPrague } from "./application/clock";
import { loadConfig } from "./infrastructure/config";
import { openSqlite } from "./infrastructure/sqlite";
import { createWebHandler } from "./web-api";

async function main() {
  const repository = await openSqlite(loadConfig().DATABASE_PATH);
  try {
    await repository.postScheduledTransactions(todayInPrague());
  } catch (error) {
    await repository.close();
    throw error;
  }
  let posting: Promise<void> | undefined;
  const timer = setInterval(() => {
    posting ??= repository
      .postScheduledTransactions(todayInPrague())
      .catch((error: unknown) =>
        console.error("Could not post scheduled transactions:", error),
      )
      .finally(() => {
        posting = undefined;
      });
  }, 60_000);
  timer.unref();
  async function closeRepository() {
    clearInterval(timer);
    await posting;
    await repository.close();
  }
  const server = createServer(
    createWebHandler(repository, { staticDir: "dist/web" }),
  );
  server.on("error", async (error) => {
    console.error("Could not start web server:", error.message);
    await closeRepository();
    process.exitCode = 1;
  });
  server.listen(3001, "127.0.0.1", () => {
    console.log("Finance Planner server listening on http://127.0.0.1:3001");
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      server.close(() => {
        void closeRepository().finally(() => process.exit(0));
      });
    });
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Server failed to start",
  );
  process.exitCode = 1;
});
