import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sql } from "../src/infra/db/client.js";
import { logger } from "../src/infra/logger.js";

try {
  const schema = await readFile(resolve("src/infra/db/schema.sql"), "utf8");
  await sql.unsafe(schema);
  logger.info("Database schema applied");
} catch (error) {
  logger.error({ err: error }, "Database migration failed");
  process.exitCode = 1;
} finally {
  await sql.end();
}