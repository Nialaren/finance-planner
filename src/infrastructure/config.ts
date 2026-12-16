import { config } from "dotenv";
import { z } from "zod";

export function loadConfig() {
  config({ quiet: true });
  return z
    .object({ DATABASE_PATH: z.string().trim().min(1) })
    .parse(process.env);
}
