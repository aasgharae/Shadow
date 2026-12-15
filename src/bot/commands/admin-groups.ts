import type { Context } from "grammy";
import { sql } from "../../infra/db/client.js";

export async function listPendingGroups(ctx: Context): Promise<void> {
  const rows = await sql`
    SELECT id, chat_id, title, username, requested_by, requested_by_name, created_at
    FROM registered_groups WHERE status = 'pending'
    ORDER BY created_at ASC LIMIT 30
  `;
  if (rows.length === 0) {
    await ctx.reply("درخواست ثبتِ در انتظار بررسی وجود ندارد.");
    return;
  }
  const lines = rows.map((r) =>
    `#${r.id} — ${r.title}\nchat_id: ${r.chat_id}\nدرخواست‌دهنده: ${r.requested_by_name ?? "نامشخص"} (${r.requested_by})\n${r.username ? "@" + r.username : "گروه خصوصی"}`
  );
  await ctx.reply("درخواست‌های در انتظار:\n\n" + lines.join("\n\n"));
}

async function reviewGroup(ctx: Context, id: number, decision: "approved" | "rejected"): Promise<void> {
  const actor = ctx.from;
  if (!actor) return;
  const rows = await sql.begin(async (tx) => {
    const found = await tx`
      SELECT id, chat_id, title, status FROM registered_groups
      WHERE id = ${id} FOR UPDATE
    `;
    const group = found[0];
    if (!group) return [];
    if (group.status !== "pending") return [{ ...group, unchanged: true }];
    const updated = await tx`
      UPDATE registered_groups
      SET status = ${decision}, reviewed_by = ${actor.id}, reviewed_at = NOW(),
          updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, chat_id, title, status
    `;
    await tx`
      INSERT INTO group_registration_audit (group_id, chat_id, actor_telegram_id, action)
      VALUES (${id}, ${group.chat_id}, ${actor.id}, ${decision === "approved" ? "approved" : "rejected"})
    `;
    return updated;
  });

  const row = rows[0];
  if (!row) {
    await ctx.reply("درخواستی با این شناسه پیدا نشد.");
  } else if ("unchanged" in row && row.unchanged) {
    await ctx.reply(`وضعیت این گروه قبلاً تغییر کرده است: ${row.status}`);
  } else {
    await ctx.reply(`گروه «${row.title}» با شناسه ${row.id} ${decision === "approved" ? "تأیید" : "رد"} شد.`);
  }
}

export async function approveGroup(ctx: Context): Promise<void> {
  const id = Number(ctx.match);
  if (!Number.isSafeInteger(id) || id <= 0) {
    await ctx.reply("شناسه درخواست معتبر نیست. نمونه: /approve_group 12");
    return;
  }
  await reviewGroup(ctx, id, "approved");
}

export async function rejectGroup(ctx: Context): Promise<void> {
  const id = Number(ctx.match);
  if (!Number.isSafeInteger(id) || id <= 0) {
    await ctx.reply("شناسه درخواست معتبر نیست. نمونه: /reject_group 12");
    return;
  }
  await reviewGroup(ctx, id, "rejected");
}