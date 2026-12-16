import { loadConfig } from "./infrastructure/config";
import { openSqlite } from "./infrastructure/sqlite";

async function main() {
  const repository = await openSqlite(loadConfig().DATABASE_PATH);
  await repository.close();
  console.log("Database migrations are up to date.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Migration failed");
  process.exitCode = 1;
});
