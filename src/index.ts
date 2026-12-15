import { Bot } from "grammy";
import { env } from "./config/env.js";
import { logger } from "./infra/logger.js";
import { sql } from "./infra/db/client.js";
import { start, help, groupStatus } from "./bot/commands/basic.js";
import { registerGroup, setGroupLink } from "./bot/commands/register.js";
import { approveGroup, rejectGroup, listPendingGroups } from "./bot/commands/admin-groups.js";
import { requirePrivateBotAdmin } from "./bot/middleware/admin.js";

const bot = new Bot(env.BOT_TOKEN);

bot.command("start", start);
bot.command("help", help);
bot.command("register", registerGroup);
bot.command("set_group_link", setGroupLink);
bot.command("status", groupStatus);

const adminOnly = requirePrivateBotAdmin();
bot.command("pending_groups", adminOnly, listPendingGroups);
bot.command("approve_group", adminOnly, approveGroup);
bot.command("reject_group", adminOnly, rejectGroup);

bot.catch((error) => {
  logger.error({ err: error.error, updateId: error.ctx.update.update_id }, "Telegram update failed");
});

bot.api.setMyCommands([
  { command: "start", description: "فعال‌سازی پروفایل" },
  { command: "help", description: "راهنمای بازی" },
  { command: "register", description: "درخواست ثبت گروه" },
  { command: "status", description: "وضعیت ثبت گروه" }
]).catch((error) => logger.warn({ err: error }, "Could not set bot command menu"));

const shutdown = async (signal: string) => {
  logger.info({ signal }, "Shutting down bot");
  bot.stop();
  await sql.end({ timeout: 5 });
  process.exit(0);
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

logger.info("Starting SHADOWS Telegram bot (long polling)");
bot.start({ onStart: (info) => logger.info({ username: info.username }, "Bot is running") });