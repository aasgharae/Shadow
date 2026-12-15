import type { Context } from "grammy";
import { sql } from "../../infra/db/client.js";

export async function start(ctx: Context): Promise<void> {
  if (ctx.chat?.type !== "private") {
    await ctx.reply("برای فعال‌سازی پروفایل و دریافت نقش‌ها و رأی‌های محرمانه، ابتدا روی لینک خصوصی ربات بزن و دستور /start را در پی‌وی اجرا کن.");
    return;
  }
  if (ctx.from) {
    const name = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(" ");
    await sql`
      INSERT INTO player_profiles (telegram_id, username, display_name)
      VALUES (${ctx.from.id}, ${ctx.from.username ?? null}, ${name || "Player"})
      ON CONFLICT (telegram_id) DO UPDATE SET
        username = EXCLUDED.username,
        display_name = EXCLUDED.display_name,
        updated_at = NOW()
    `;
  }
  await ctx.reply(
    "به SHADOWS خوش آمدی.\n\nاینجا بازی با نقش‌های مخفی، جناح‌ها، اتحادها و خیانت پیش می‌رود.\n\nبرای راهنما /help را بزن. برای شرکت در بازی باید ابتدا همین گفت‌وگوی خصوصی را فعال نگه داری."
  );
}

export async function help(ctx: Context): Promise<void> {
  await ctx.reply(
    "راهنمای SHADOWS\n\n/start — فعال‌سازی پروفایل خصوصی\n/help — راهنما\n/register — درخواست ثبت گروه (فقط توسط ادمین گروه و داخل گروه)\n/status — وضعیت ثبت گروه\n\nنقش‌ها، رأی‌ها و توانایی‌های محرمانه فقط در گفت‌وگوی خصوصی ارسال می‌شوند."
  );
}

export async function groupStatus(ctx: Context): Promise<void> {
  const chat = ctx.chat;
  if (!chat || (chat.type !== "group" && chat.type !== "supergroup")) {
    await ctx.reply("این دستور را داخل گروه اجرا کنید.");
    return;
  }
  const rows = await sql`SELECT id, status FROM registered_groups WHERE chat_id = ${chat.id} LIMIT 1`;
  const row = rows[0];
  await ctx.reply(row ? `وضعیت ثبت این گروه: ${row.status} (شناسه درخواست: ${row.id})` : "این گروه هنوز درخواست ثبت نداده است. ادمین گروه می‌تواند /register را اجرا کند.");
}