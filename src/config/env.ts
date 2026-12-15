import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  BOT_TOKEN: z.string().min(1, "BOT_TOKEN is required"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  BOT_OWNER_IDS: z.string().default(""),
  BOT_ADMIN_IDS: z.string().default(""),
  LOG_LEVEL: z.string().default("info"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${details}`);
}

function parseIds(value: string): Set<number> {
  return new Set(value.split(",").map((part) => Number(part.trim())).filter((id) => Number.isSafeInteger(id) && id > 0));
}

export const env = {
  ...parsed.data,
  ownerIds: parseIds(parsed.data.BOT_OWNER_IDS),
  adminIds: parseIds(parsed.data.BOT_ADMIN_IDS),
};