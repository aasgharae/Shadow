import { InlineKeyboard, type Context } from "grammy";
import type { TransactionSql } from "postgres";
import { sql } from "../../infra/db/client.js";
import {
  createRoleMatch, startRoleMatch, submitRoleAction, type RoleAction,
  type RoleMatchState, type RolePlayer
} from "../../game/engine/role-engine.js";
import {
  beginVoting, castVote, openVote, resolveVote, type VoteSession
} from "../../game/engine/voting-engine.js";
import {
  beginNight, type RoleKey
} from "../../game/engine/role-engine.js";
import {
  beginQueuedNight, queueNightAction, resolveNightActionQueue,
  type NightActionQueue
} from "../../game/engine/night-resolution.js";
import { buildDeathReport } from "../../game/engine/message-engine.js";

type MatchRow = {
  id: string;
  group_id: number;
  phase: string | null;
  state_json: RoleMatchState | null;
  vote_session_json: VoteSession | null;
  night_queue_json: NightActionQueue | null;
};

const ACTION_CODES: Record<string, RoleAction["kind"]> = {
  sl: "sleep", fr: "freeze", se: "soul_exchange", pr: "protect",
  cv: "convert", vv: "vampire_visit", ci: "cult_invite", in: "inspect",
  hu: "hunt", wa: "wolf_attack", ka: "killer_attack", va: "vampire_attack",
  oi: "oil", ig: "ignite", sh: "shoot", bs: "blacksmith",
  ma: "declare_mayor", tr: "declare_troublemaker", pa: "pacify", vi: "visit"
};
const ACTION_LABELS: Partial<Record<RoleAction["kind"], string>> = {
  sleep: "خواباندن همه", freeze: "منجمد کردن", soul_exchange: "تبادل روح",
  protect: "محافظت", convert: "تبدیل به خون‌آشام", vampire_visit: "مراجعه خون‌آشام",
  cult_invite: "دعوت به فرقه", inspect: "بررسی نقش", hunt: "ردیابی فرقه",
  wolf_attack: "حمله گرگ‌ها", killer_attack: "حمله قاتل افسانه‌ای",
  vampire_attack: "حمله خون‌آشام به قاتل", oil: "آغشته‌کردن خانه", ignite: "آتش‌زدن",
  shoot: "شلیک", blacksmith: "فعال‌کردن آهنگری", declare_mayor: "اعلام کدخدایی",
  declare_troublemaker: "فعال‌کردن دردسرساز", pacify: "لغو رأی روزانه", visit: "مراجعه"
};

function compactId(id: string): string { return id.replaceAll("-", ""); }
function decodeId(id: string): string {
  if (!/^[a-f0-9]{32}$/i.test(id)) throw new Error("شناسه بازی نامعتبر است.");
  return id.slice(0, 8) + "-" + id.slice(8, 12) + "-" + id.slice(12, 16) + "-" + id.slice(16, 20) + "-" + id.slice(20);
}
function getAlive(state: RoleMatchState): RolePlayer[] {
  return state.players.filter(player => player.state === "alive");
}
function getNames(rows: Array<{ telegram_id: number | string; display_name: string | null }>): Record<number, string> {
  return Object.fromEntries(rows.map(row => [Number(row.telegram_id), row.display_name ?? "بازیکن"]));
}

async function assertGroupAdmin(ctx: Context): Promise<boolean> {
  if (!ctx.chat || !ctx.from || (ctx.chat.type !== "group" && ctx.chat.type !== "supergroup")) return false;
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
    return member.status === "creator" || member.status === "administrator";
  } catch { return false; }
}

async function lockMatch(tx: TransactionSql, chatId: number): Promise<MatchRow | undefined> {
  const rows = await tx`
    SELECT gm.id, gm.group_id, gm.phase, gm.state_json, gm.vote_session_json, gm.night_queue_json
    FROM game_matches gm
    JOIN registered_groups rg ON rg.id = gm.group_id
    WHERE rg.chat_id = ${chatId} AND rg.status = 'approved' AND gm.status = 'active'
    ORDER BY gm.created_at DESC LIMIT 1 FOR UPDATE OF gm
  `;
  return rows[0] as MatchRow | undefined;
}

async function loadState(tx: TransactionSql, row: MatchRow): Promise<RoleMatchState> {
  if (row.state_json) return row.state_json;
  const records = await tx`
    SELECT gp.telegram_id, gp.state, gp.role_key, gp.faction_key
    FROM game_players gp WHERE gp.match_id = ${row.id} ORDER BY gp.joined_at
  `;
  if (records.length < 6) throw new Error("برای شروع بازی حداقل ۶ بازیکن لازم است.");
  if (records.some(p => !p.role_key || !p.faction_key)) throw new Error("نقش همه بازیکنان باید پیش از شروع بازی تعیین شده باشد.");
  const players: RolePlayer[] = records.map(p => ({
    telegramId: Number(p.telegram_id),
    state: p.state as RolePlayer["state"],
    roleKey: p.role_key as RoleKey,
    factionKey: p.faction_key as RolePlayer["factionKey"]
  }));
  const state = startRoleMatch(createRoleMatch(String(row.id), players));
  return state;
}

async function saveState(tx: TransactionSql, row: MatchRow, state: RoleMatchState, extra?: {
  vote?: VoteSession | null;
  queue?: NightActionQueue | null;
}): Promise<void> {
  await tx`
    UPDATE game_matches SET state_json = ${JSON.stringify(state)}::jsonb,
      phase = ${state.phase},
      status = ${state.finished ? "finished" : "active"},
      finished_at = CASE WHEN ${state.finished} THEN NOW() ELSE finished_at END,
      vote_session_json = ${extra && "vote" in extra ? JSON.stringify(extra.vote) : row.vote_session_json ? JSON.stringify(row.vote_session_json) : null}::jsonb,
      night_queue_json = ${extra && "queue" in extra ? JSON.stringify(extra.queue) : row.night_queue_json ? JSON.stringify(row.night_queue_json) : null}::jsonb
    WHERE id = ${row.id}
  `;
  for (const player of state.players) {
    await tx`
      UPDATE game_players SET state = ${player.state}, role_key = ${player.roleKey}, faction_key = ${player.factionKey}
      WHERE match_id = ${row.id} AND telegram_id = ${player.telegramId}
    `;
  }
}

function targetKeyboard(state: RoleMatchState, action: RoleAction["kind"], matchId: string, actorId: number): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const targets = getAlive(state).filter(target => target.telegramId !== actorId);
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i]!;
    const label = `بازیکن ${target.telegramId}`;
    const code = Object.entries(ACTION_CODES).find(([, kind]) => kind === action)?.[0];
    if (!code) continue;
    keyboard.text(label, `n:${compactId(matchId)}:${code}:${target.telegramId}`);
    if (i % 2 === 1) keyboard.row();
  }
  return keyboard;
}

function availableActions(player: RolePlayer, phase: "day" | "night"): Array<{ kind: RoleAction["kind"]; needsTarget: boolean }> {
  if (phase === "day") {
    const day: Partial<Record<RoleKey, Array<{ kind: RoleAction["kind"]; needsTarget: boolean }>>> = {
      gunslinger: [{kind:"shoot",needsTarget:true}],
      blacksmith: [{kind:"blacksmith",needsTarget:false}],
      mayor: [{kind:"declare_mayor",needsTarget:false}],
      troublemaker: [{kind:"declare_troublemaker",needsTarget:false}],
      pacifist: [{kind:"pacify",needsTarget:false}],
      detective: [{kind:"inspect",needsTarget:true}],
      prostitute: [{kind:"visit",needsTarget:true}]
    };
    return day[player.roleKey] ?? [];
  }
  const night: Partial<Record<RoleKey, Array<{ kind: RoleAction["kind"]; needsTarget: boolean }>>> = {
    sleepwalker: [{kind:"sleep",needsTarget:false}],
    ice_queen: [{kind:"freeze",needsTarget:true}],
    shadow_rider: [{kind:"soul_exchange",needsTarget:true}],
    guardian_angel: [{kind:"protect",needsTarget:true}],
    original_vampire: [{kind:"convert",needsTarget:true}],
    vampire: [{kind:"vampire_visit",needsTarget:true},{kind:"convert",needsTarget:true},{kind:"vampire_attack",needsTarget:true}],
    cult_leader: [{kind:"cult_invite",needsTarget:true}],
    cultist: [{kind:"cult_invite",needsTarget:true}],
    seer: [{kind:"inspect",needsTarget:true}],
    hunter: [{kind:"hunt",needsTarget:true}],
    werewolf: [{kind:"wolf_attack",needsTarget:true}],
    alpha_wolf: [{kind:"wolf_attack",needsTarget:true}],
    x_wolf: [{kind:"wolf_attack",needsTarget:true}],
    wolf_cub: [{kind:"wolf_attack",needsTarget:true}],
    queen_of_forest: [{kind:"wolf_attack",needsTarget:true}],
    legendary_killer: [{kind:"killer_attack",needsTarget:true}],
    king_of_fire: [{kind:"oil",needsTarget:true},{kind:"ignite",needsTarget:false}],
    arsonist: [{kind:"oil",needsTarget:true},{kind:"ignite",needsTarget:false}]
  };
  return night[player.roleKey] ?? [];
}

async function sendActionMenu(ctx: Context, state: RoleMatchState, playerId: number, phase: "day" | "night"): Promise<void> {
  const player = state.players.find(p => p.telegramId === playerId);
  if (!player || player.state !== "alive") return;
  const actions = availableActions(player, phase);
  if (!actions.length) return;
  const keyboard = new InlineKeyboard();
  for (const action of actions) {
    if (action.needsTarget) {
      const code = Object.entries(ACTION_CODES).find(([, kind]) => kind === action.kind)?.[0];
      if (!code) continue;
      keyboard.text(ACTION_LABELS[action.kind] ?? action.kind, `menu:${compactId(state.id)}:${code}`).row();
    } else {
      const code = Object.entries(ACTION_CODES).find(([, kind]) => kind === action.kind)?.[0];
      if (!code) continue;
      keyboard.text(ACTION_LABELS[action.kind] ?? action.kind, `n:${compactId(state.id)}:${code}:0`).row();
    }
  }
  await ctx.api.sendMessage(playerId, phase === "night" ? "🌙 شب آغاز شده است. توانایی محرمانه‌ات را انتخاب کن:" : "☀️ روز است. توانایی روزانه‌ات را انتخاب کن:", { reply_markup: keyboard });
}

export async function beginDailyVoting(ctx: Context): Promise<void> {
  if (!await assertGroupAdmin(ctx) || !ctx.chat) { await ctx.reply("فقط ادمین گروه می‌تواند مرحله رأی‌گیری را آغاز کند."); return; }
  const result = await sql.begin(async tx => {
    const row = await lockMatch(tx, ctx.chat!.id);
    if (!row) return { error: "بازی فعالی برای این گروه پیدا نشد." };
    const state = await loadState(tx, row);
    if (!beginVoting(state)) {
      await saveState(tx, row, state, { vote: null });
      return { error: "صلح‌گرا رأی امروز را لغو کرده است." };
    }
    const session = openVote(state);
    await saveState(tx, row, state, { vote: session, queue: null });
    const players = await tx`SELECT gp.telegram_id FROM game_players gp WHERE gp.match_id = ${row.id} AND gp.state = 'alive'`;
    return { matchId: String(row.id), state, playerIds: players.map(p => Number(p.telegram_id)) };
  });
  if ("error" in result) { await ctx.reply(result.error); return; }
  let sent = 0;
  for (const voterId of result.playerIds) {
    const keyboard = new InlineKeyboard();
    for (const target of getAlive(result.state)) {
      if (target.telegramId === voterId) continue;
      keyboard.text(`بازیکن ${target.telegramId}`, `v:${compactId(result.matchId)}:${target.telegramId}`);
      if (keyboard.inline_keyboard.at(-1)?.length === 2) keyboard.row();
    }
    try { await ctx.api.sendMessage(voterId, `🗳 رأی‌گیری روز ${result.state.day}\nبه یک بازیکن رأی بده. رأی تو محرمانه است.`, { reply_markup: keyboard }); sent++; }
    catch { /* User has not opened the bot; they cannot receive private ballots. */ }
  }
  await ctx.reply(`رأی‌گیری خصوصی آغاز شد. پیام رأی برای ${sent} نفر از ${result.playerIds.length} بازیکن ارسال شد.`);
}

async function resolveAndAnnounceVote(ctx: Context, matchId: string, session: VoteSession, sheriffShotTargetId?: number, sheriffActorId?: number): Promise<string> {
  return await sql.begin(async tx => {
    const rows = await tx`SELECT id, group_id, phase, state_json, vote_session_json, night_queue_json FROM game_matches WHERE id = ${matchId} FOR UPDATE`;
    const row = rows[0] as MatchRow | undefined;
    if (!row || !row.state_json) throw new Error("بازی فعال پیدا نشد.");
    const state = row.state_json;
    const eventStart = state.events.length;
    if (sheriffShotTargetId !== undefined) {
      const sheriff = state.players.find(player => player.roleKey === "sheriff" && player.state === "alive");
      if (!sheriff || sheriff.telegramId !== sheriffActorId) throw new Error("فقط خود کلانتر می‌تواند هدف آخرین گلوله را انتخاب کند.");
    }
    const resolved = resolveVote(state, session, sheriffShotTargetId);
    await saveState(tx, row, resolved.state, { vote: null });
    const namesRows = await tx`SELECT gp.telegram_id, pp.display_name FROM game_players gp LEFT JOIN player_profiles pp ON pp.telegram_id = gp.telegram_id WHERE gp.match_id = ${row.id}`;
    const bulletin = buildDeathReport(state, getNames(namesRows as unknown as Array<{ telegram_id: number | string; display_name: string | null }>), eventStart, "⚖️ گزارش مرگ‌های روز");
    return bulletin.deathCount > 0 ? `${resolved.result.message}\n\n${bulletin.text}` : resolved.result.message;
  });
}

export async function startNightPhase(ctx: Context): Promise<void> {
  if (!await assertGroupAdmin(ctx) || !ctx.chat) { await ctx.reply("فقط ادمین گروه می‌تواند شب را آغاز کند."); return; }
  const result = await sql.begin(async tx => {
    const row = await lockMatch(tx, ctx.chat!.id);
    if (!row) return { error: "بازی فعالی برای این گروه پیدا نشد." };
    const state = await loadState(tx, row);
    const opened = beginQueuedNight(state);
    await saveState(tx, row, opened.state, { vote: null, queue: opened.queue });
    return { state: opened.state, matchId: String(row.id) };
  });
  if ("error" in result) { await ctx.reply(result.error); return; }
  let sent = 0;
  for (const player of getAlive(result.state)) {
    try { await sendActionMenu(ctx, result.state, player.telegramId, "night"); sent++; }
    catch { /* Private chat may not have been started. */ }
  }
  await ctx.reply(`🌙 شب ${result.state.night} آغاز شد. پیام توانایی‌ها برای ${sent} بازیکن ارسال شد.`);
}

export async function resolveNightPhase(ctx: Context): Promise<void> {
  if (!await assertGroupAdmin(ctx) || !ctx.chat) { await ctx.reply("فقط ادمین گروه می‌تواند شب را ببندد."); return; }
  const result = await sql.begin(async tx => {
    const row = await lockMatch(tx, ctx.chat!.id);
    if (!row) return { error: "بازی فعالی برای این گروه پیدا نشد." };
    if (!row.state_json || !row.night_queue_json) return { error: "شب فعالی برای حل‌وفصل وجود ندارد." };
    const state = resolveNightActionQueue(row.state_json, row.night_queue_json);
    await saveState(tx, row, state, { queue: null, vote: null });
    const players = await tx`SELECT gp.telegram_id, pp.display_name FROM game_players gp LEFT JOIN player_profiles pp ON pp.telegram_id = gp.telegram_id WHERE gp.match_id = ${row.id}`;
    return { state, names: getNames(players as unknown as Array<{ telegram_id: number | string; display_name: string | null }>), groupId: Number((await tx`SELECT chat_id FROM registered_groups WHERE id = ${row.group_id}`)[0]?.chat_id) };
  });
  if ("error" in result) { await ctx.reply(result.error); return; }
  const report = buildDeathReport(result.state, result.names, result.state.nightEventStart ?? 0, "🌅 گزارش سپیده‌دم");
  await ctx.api.sendMessage(result.groupId, report.text);
  await sendPrivateNightResults(ctx, result.state);
  for (const player of getAlive(result.state)) {
    try { await sendActionMenu(ctx, result.state, player.telegramId, "day"); } catch { /* Private chat may not be available. */ }
  }
}

async function sendPrivateNightResults(ctx: Context, state: RoleMatchState): Promise<void> {
  const start = state.nightEventStart ?? 0;
  for (const event of state.events.slice(start)) {
    if (!event.actorId) continue;
    let message: string | undefined;
    if (event.type === "inspection" && event.targetId !== undefined) message = `🔎 نتیجه بررسی بازیکن ${event.targetId}: ${event.detail}`;
    if (event.type === "cult_check" && event.targetId !== undefined) message = `نتیجه ردیابی بازیکن ${event.targetId}: ${event.detail === "cult" ? "عضو فرقه است" : "نتیجه مشخص نشد"}`;
    if (event.type === "detective_exposed_to_wolves") message = "⚠️ هویت تو برای تیم گرگ‌ها فاش شده است.";
    if (event.type === "vampire_blood_drank") message = "🩸 خون هدف را نوشیدی؛ او وقایع امشب را به خاطر نخواهد آورد.";
    if (message) {
      try { await ctx.api.sendMessage(event.actorId, message); } catch { /* Private delivery unavailable. */ }
    }
  }
}

export async function openPersonalActions(ctx: Context): Promise<void> {
  if (ctx.chat?.type !== "private" || !ctx.from) { await ctx.reply("این دستور را در گفت‌وگوی خصوصی ربات اجرا کن."); return; }
  const rows = await sql`
    SELECT gm.id, gm.group_id, gm.phase, gm.state_json, gm.vote_session_json, gm.night_queue_json
    FROM game_matches gm
    JOIN game_players gp ON gp.match_id = gm.id
    WHERE gp.telegram_id = ${ctx.from.id} AND gm.status = 'active'
    ORDER BY gm.created_at DESC LIMIT 1
  `;
  const found = rows[0] as MatchRow | undefined;
  if (!found) { await ctx.reply("بازی فعالی برای تو پیدا نشد."); return; }
  const state = found.state_json ?? await sql.begin(async tx => {
    const locked = await tx`SELECT id, group_id, phase, state_json, vote_session_json, night_queue_json FROM game_matches WHERE id = ${found.id} FOR UPDATE`;
    const current = locked[0] as MatchRow | undefined;
    if (!current) throw new Error("بازی فعال پیدا نشد.");
    const initialized = await loadState(tx, current);
    await saveState(tx, current, initialized);
    return initialized;
  });
  const phase = state.phase;
  if (phase !== "day" && phase !== "night") { await ctx.reply("در این مرحله امکان استفاده از توانایی وجود ندارد."); return; }
  await sendActionMenu(ctx, state, ctx.from.id, phase);
}

export async function handleGameplayCallback(ctx: Context): Promise<void> {
  const data = ctx.callbackQuery && "data" in ctx.callbackQuery ? ctx.callbackQuery.data : "";
  if (!data || !ctx.from) return;
  try {
    const [type, shortId, code, targetText] = data.split(":");
    const matchId = decodeId(shortId ?? "");
    if (type === "menu") {
      const kind = ACTION_CODES[code ?? ""];
      if (!kind || ctx.chat?.type !== "private") throw new Error("درخواست نامعتبر است.");
      const rows = await sql`SELECT state_json FROM game_matches WHERE id = ${matchId} AND status = 'active'`;
      const state = rows[0]?.state_json as RoleMatchState | undefined;
      if (!state || state.phase !== "day" && state.phase !== "night") throw new Error("مرحله بازی تغییر کرده است.");
      const caller = state.players.find(player => player.telegramId === ctx.from!.id);
      if (!caller || caller.state !== "alive") throw new Error("فقط بازیکن زنده این بازی می‌تواند توانایی انتخاب کند.");
      await ctx.editMessageReplyMarkup({ reply_markup: targetKeyboard(state, kind, matchId, ctx.from.id) });
      await ctx.answerCallbackQuery({ text: "بازیکن موردنظر را انتخاب کن." });
      return;
    }
    if (type === "v") {
      const targetId = Number(code);
      const outcome = await sql.begin(async tx => {
        const rows = await tx`SELECT id, group_id, phase, state_json, vote_session_json, night_queue_json FROM game_matches WHERE id = ${matchId} FOR UPDATE`;
        const row = rows[0] as MatchRow | undefined;
        if (!row?.state_json || !row.vote_session_json) throw new Error("رأی‌گیری فعال نیست.");
        const session = castVote(row.state_json, row.vote_session_json, ctx.from!.id, targetId);
        await saveState(tx, row, row.state_json, { vote: session });
        const aliveCount = getAlive(row.state_json).length;
        const complete = Object.keys(session.votes).length >= aliveCount;
        return { session, complete, state: row.state_json, groupId: Number((await tx`SELECT chat_id FROM registered_groups WHERE id = ${row.group_id}`)[0]?.chat_id) };
      });
      await ctx.answerCallbackQuery({ text: "رأی محرمانه تو ثبت شد." });
      await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() });
      if (outcome.complete) {
        const totals = new Map<number, number>();
        for (const [voter, target] of Object.entries(outcome.session.votes)) {
          const voterPlayer = outcome.state.players.find(p => p.telegramId === Number(voter));
          totals.set(target, (totals.get(target) ?? 0) + (voterPlayer?.roleKey === "mayor" && voterPlayer.revealed ? 2 : 1));
        }
        const sorted = [...totals.entries()].sort((a,b)=>b[1]-a[1]);
        const leader = sorted[0];
        if (leader && sorted[1]?.[1] !== leader[1]) {
          const sheriff = outcome.state.players.find(p => p.telegramId === leader[0]);
          if (sheriff?.roleKey === "sheriff" && !sheriff.sheriffBulletUsed) {
            const keyboard = new InlineKeyboard();
            for (const target of getAlive(outcome.state)) {
              if (target.telegramId !== sheriff.telegramId) keyboard.text(`بازیکن ${target.telegramId}`, `s:${shortId}:${target.telegramId}`).row();
            }
            try { await ctx.api.sendMessage(sheriff.telegramId, "کلانتر در آستانه اعدام است. هدف آخرین گلوله‌ات را انتخاب کن:", { reply_markup: keyboard }); } catch { await ctx.api.sendMessage(outcome.groupId, "برای نهایی‌شدن رأی، کلانتر باید هدف آخرین گلوله را انتخاب کند؛ اما دسترسی خصوصی او فعال نیست."); }
            return;
          }
        }
        const message = await resolveAndAnnounceVote(ctx, matchId, outcome.session);
        await ctx.api.sendMessage(outcome.groupId, message);
      }
      return;
    }
    if (type === "s") {
      const shotTarget = Number(code);
      const rows = await sql`SELECT id, group_id, phase, state_json, vote_session_json, night_queue_json FROM game_matches WHERE id = ${matchId}`;
      const row = rows[0] as MatchRow | undefined;
      if (!row?.vote_session_json || !row.state_json) throw new Error("رأی‌گیری پیدا نشد.");
      const message = await resolveAndAnnounceVote(ctx, matchId, row.vote_session_json, shotTarget, ctx.from.id);
      const group = await sql`SELECT chat_id FROM registered_groups WHERE id = ${row.group_id}`;
      await ctx.api.sendMessage(Number(group[0]?.chat_id), message);
      await ctx.answerCallbackQuery({ text: "انتخاب آخرین گلوله ثبت شد." });
      return;
    }
    if (type === "n") {
      const kind = ACTION_CODES[code ?? ""];
      if (!kind) throw new Error("توانایی نامعتبر است.");
      const targetId = Number(targetText ?? "0");
      const action = (targetId > 0 ? {kind,actorId:ctx.from.id,targetId} : {kind,actorId:ctx.from.id}) as RoleAction;
      const result = await sql.begin(async tx => {
        const rows = await tx`SELECT id, group_id, phase, state_json, vote_session_json, night_queue_json FROM game_matches WHERE id = ${matchId} FOR UPDATE`;
        const row = rows[0] as MatchRow | undefined;
        if (!row?.state_json) throw new Error("بازی فعال نیست.");
        const phase = row.state_json.phase;
        const eventStart = row.state_json.events.length;
        if (phase === "night") {
          if (!row.night_queue_json) throw new Error("صف فعالیت شبانه بسته شده است.");
          const queue = queueNightAction(row.state_json, row.night_queue_json, action);
          await saveState(tx, row, row.state_json, { queue });
          return { phase, eventStart, state: row.state_json, events: [] as RoleMatchState["events"], wolfIds: [] as number[] };
        }
        submitRoleAction(row.state_json, action);
        await saveState(tx, row, row.state_json);
        const namesRows = await tx`SELECT gp.telegram_id, pp.display_name FROM game_players gp LEFT JOIN player_profiles pp ON pp.telegram_id = gp.telegram_id WHERE gp.match_id = ${row.id}`;
        const groupRows = await tx`SELECT chat_id FROM registered_groups WHERE id = ${row.group_id}`;
        return {
          phase, eventStart, state: row.state_json,
          events: row.state_json.events.slice(eventStart),
          wolfIds: row.state_json.players.filter(player => player.state === "alive" && player.factionKey === "wolves").map(player => player.telegramId),
          names: getNames(namesRows as unknown as Array<{ telegram_id: number | string; display_name: string | null }>),
          groupId: Number(groupRows[0]?.chat_id)
        };
      });
      await ctx.answerCallbackQuery({ text: "انتخاب تو ثبت شد و محرمانه می‌ماند." });
      await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() });
      if (result.phase === "day") {
        for (const event of result.events) {
          if (event.type === "inspection" && event.targetId !== undefined) {
            try { await ctx.api.sendMessage(ctx.from.id, `🔎 نتیجه بررسی بازیکن ${event.targetId}: ${event.detail}`); } catch { /* Private delivery unavailable. */ }
          }
          if (event.type === "detective_exposed_to_wolves") {
            for (const wolfId of result.wolfIds) {
              try { await ctx.api.sendMessage(wolfId, "🕵️ هویت کارآگاه برای تیم گرگ‌ها فاش شده است."); } catch { /* Private delivery unavailable. */ }
            }
          }
        }
        if (result.names && result.groupId) {
          const bulletin = buildDeathReport(result.state, result.names, result.eventStart, "⚖️ گزارش رویداد روز");
          if (bulletin.deathCount > 0) await ctx.api.sendMessage(result.groupId, bulletin.text);
          const publicEvents = result.events.filter(event => ["mayor_declared","gunslinger_revealed","troublemaker_activated","wolves_silenced"].includes(event.type));
          for (const event of publicEvents) {
            const actor = result.state.players.find(player => player.telegramId === event.actorId);
            const roleName = actor?.roleKey;
            const publicText = event.type === "mayor_declared" ? "📣 یک بازیکن هویت کدخدا را اعلام کرد؛ رأی او از این پس دو برابر محاسبه می‌شود."
              : event.type === "gunslinger_revealed" ? "🔫 تفنگدار هویت خود را آشکار کرد."
              : event.type === "troublemaker_activated" ? "⚠️ دردسرساز هویت خود را اعلام کرد و توانایی‌اش را فعال ساخت."
              : "⚒ آهنگر توانایی خود را فعال کرد؛ توانایی‌های تیم گرگ‌ها در شب پیش رو از کار می‌افتد.";
            if (roleName) await ctx.api.sendMessage(result.groupId, publicText);
          }
        }
      }
      return;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "خطای نامشخص";
    await ctx.answerCallbackQuery({ text: message.slice(0, 180), show_alert: true });
  }
}
