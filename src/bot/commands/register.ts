import type { Context } from "grammy";
import { sql } from "../../infra/db/client.js";
import { logger } from "../../infra/logger.js";

export async function registerGroup(ctx: Context): Promise<void> {
  const chat = ctx.chat;
  const user = ctx.from;
  if (!chat || !user || (chat.type !== "group" && chat.type !== "supergroup")) {
    await ctx.reply("برای ثبت گروه، دستور /register را داخل همان گروه اجرا کنید.");
    return;
  }

  const member = await ctx.api.getChatMember(chat.id, user.id);
  if (member.status !== "administrator" && member.status !== "creator") {
    await ctx.reply("درخواست ثبت گروه فقط توسط مالک یا ادمین همان گروه قابل ارسال است.");
    return;
  }

  const bot = await ctx.api.getMe();
  const botMember = await ctx.api.getChatMember(chat.id, bot.id);
  if (botMember.status === "left" || botMember.status === "kicked") {
    await ctx.reply("ربات به گروه دسترسی ندارد. ابتدا آن را به گروه اضافه کنید.");
    return;
  }

  const title = chat.title ?? "Untitled group";
  const username = "username" in chat ? chat.username ?? null : null;
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(" ");

  const rows = await sql`
    INSERT INTO registered_groups (chat_id, title, username, status, requested_by, requested_by_name)
    VALUES (${chat.id}, ${title}, ${username}, 'pending', ${user.id}, ${displayName})
    ON CONFLICT (chat_id) DO UPDATE SET
      title = EXCLUDED.title,
      username = EXCLUDED.username,
      requested_by = EXCLUDED.requested_by,
      requested_by_name = EXCLUDED.requested_by_name,
      status = CASE
        WHEN registered_groups.status = 'approved' THEN 'approved'
        WHEN registered_groups.status = 'suspended' THEN 'suspended'
        ELSE 'pending'
      END,
      updated_at = NOW()
    RETURNING id, status
  `;

  const row = rows[0];
  if (!row) throw new Error("Group registration upsert returned no row");

  await sql`
    INSERT INTO group_registration_audit (group_id, chat_id, actor_telegram_id, action, details)
    VALUES (${row.id}, ${chat.id}, ${user.id}, 'requested', ${JSON.stringify({ title, username })}::jsonb)
  `;

  logger.info({ groupId: row.id, chatId: chat.id, requesterId: user.id }, "Group registration requested");
  await ctx.reply(
    row.status === "approved"
      ? "این گروه قبلاً تأیید شده است. وضعیت فعلی حفظ شد."
      : `درخواست ثبت گروه با شناسه ${row.id} ارسال شد و در انتظار بررسی مالک یا ادمین ربات است. تا زمان تأیید، امکان شروع بازی وجود ندارد.`
  );
}