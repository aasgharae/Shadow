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
  if (botMember.status === "left" || botMember.status === "kicked" ||
      (botMember.status === "restricted" && !botMember.can_send_messages)) {
    await ctx.reply("ربات امکان ارسال پیام در این گروه را ندارد. دسترسی ارسال پیام را فعال کنید.");
    return;
  }

  const title = chat.title ?? "Untitled group";
  const username = "username" in chat ? chat.username ?? null : null;
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(" ");
  const publicLink = username ? `https://t.me/${username}` : null;

  const rows = await sql`
    INSERT INTO registered_groups (chat_id, title, username, invite_link, status, requested_by, requested_by_name)
    VALUES (${chat.id}, ${title}, ${username}, ${publicLink}, 'pending', ${user.id}, ${displayName})
    ON CONFLICT (chat_id) DO UPDATE SET
      title = EXCLUDED.title,
      username = EXCLUDED.username,
      invite_link = COALESCE(registered_groups.invite_link, EXCLUDED.invite_link),
      requested_by = EXCLUDED.requested_by,
      requested_by_name = EXCLUDED.requested_by_name,
      status = CASE
        WHEN registered_groups.status = 'approved' THEN 'approved'
        WHEN registered_groups.status = 'suspended' THEN 'suspended'
        ELSE 'pending'
      END,
      updated_at = NOW()
    RETURNING id, status, invite_link
  `;

  const row = rows[0];
  if (!row) throw new Error("Group registration upsert returned no row");

  await sql`
    INSERT INTO group_registration_audit (group_id, chat_id, actor_telegram_id, action, details)
    VALUES (${row.id}, ${chat.id}, ${user.id}, 'requested', ${JSON.stringify({ title, username, hasLink: Boolean(row.invite_link) })}::jsonb)
  `;

  logger.info({ groupId: row.id, chatId: chat.id, requesterId: user.id }, "Group registration requested");
  const linkMessage = row.invite_link
    ? ""
    : `\n\nچون گروه خصوصی است، لینک دعوت را در پی‌وی ربات با دستور زیر ارسال کن:\n/set_group_link ${row.id} https://t.me/+INVITE_CODE`;
  await ctx.reply(
    row.status === "approved"
      ? "این گروه قبلاً تأیید شده است. وضعیت فعلی حفظ شد."
      : `درخواست ثبت گروه با شناسه ${row.id} ارسال شد و در انتظار بررسی مالک یا ادمین ربات است. تا زمان تأیید، امکان شروع بازی وجود ندارد.${linkMessage}`
  );
}

export async function setGroupLink(ctx: Context): Promise<void> {
  if (ctx.chat?.type !== "private" || !ctx.from) {
    await ctx.reply("این دستور را فقط در پی‌وی ربات اجرا کن.");
    return;
  }
  const input = String(ctx.match ?? "").trim();
  const match = input.match(/^(\d+)\s+(https:\/\/(?:t\.me|telegram\.me)\/\S+)$/i);
  if (!match) {
    await ctx.reply("فرمت درست: /set_group_link شناسه https://t.me/+INVITE_CODE");
    return;
  }
  const requestId = Number(match[1] ?? "");
  const link = match[2] ?? "";
  const rows = await sql`
    SELECT id, chat_id, requested_by, status FROM registered_groups
    WHERE id = ${requestId} LIMIT 1
  `;
  const group = rows[0];
  if (!group || Number(group.requested_by) !== ctx.from.id) {
    await ctx.reply("این درخواست پیدا نشد یا متعلق به حساب شما نیست.");
    return;
  }
  const member = await ctx.api.getChatMember(Number(group.chat_id), ctx.from.id);
  if (member.status !== "administrator" && member.status !== "creator") {
    await ctx.reply("برای ثبت لینک، باید هنوز مالک یا ادمین همان گروه باشی.");
    return;
  }
  await sql`
    UPDATE registered_groups SET invite_link = ${link}, updated_at = NOW()
    WHERE id = ${requestId}
  `;
  await sql`
    INSERT INTO group_registration_audit (group_id, chat_id, actor_telegram_id, action, details)
    VALUES (${requestId}, ${group.chat_id}, ${ctx.from.id}, 'requested', ${JSON.stringify({ linkUpdated: true })}::jsonb)
  `;
  await ctx.reply("لینک گروه به درخواست ثبت اضافه شد. حالا مالک یا ادمین ربات می‌تواند آن را بررسی کند.");
}