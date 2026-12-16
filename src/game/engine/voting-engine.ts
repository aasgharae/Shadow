import type { RoleMatchState } from "./role-engine.js";
import { resolveExecution } from "./role-engine.js";

export interface VoteSession {
  matchId: string;
  day: number;
  votes: Record<number, number>;
  resolved: boolean;
}

export interface VoteResult {
  executedPlayerId?: number;
  tiedPlayerIds: number[];
  totals: Array<{ playerId: number; votes: number }>;
  message: string;
}

/** Opens one private-ballot session for the current day. */
export function openVote(state: RoleMatchState): VoteSession {
  if (state.finished || state.phase !== "voting") throw new Error("Voting phase is not active");
  return { matchId: state.id, day: state.day, votes: {}, resolved: false };
}

/** A living player may submit exactly one ballot. The ballot is stored privately. */
export function castVote(state: RoleMatchState, session: VoteSession, voterId: number, targetId: number): VoteSession {
  assertSession(state, session);
  const voter = state.players.find(p => p.telegramId === voterId);
  const target = state.players.find(p => p.telegramId === targetId);
  if (!voter || voter.state !== "alive") throw new Error("Only living players may vote");
  if (!target || target.state !== "alive" || voterId === targetId) throw new Error("Invalid vote target");
  if (Object.prototype.hasOwnProperty.call(session.votes, String(voterId))) throw new Error("Player has already voted");
  return { ...session, votes: { ...session.votes, [voterId]: targetId } };
}

function assertSession(state: RoleMatchState, session: VoteSession): void {
  if (session.resolved || state.finished || state.phase !== "voting" ||
      session.matchId !== state.id || session.day !== state.day) {
    throw new Error("Vote session is closed or does not match the active match");
  }
}

/**
 * Resolves the ballot. Mayor's publicly declared vote has weight two.
 * A tie results in no execution; this conservative default is explicit until
 * the game's tie-break rule is approved.
 */
export function resolveVote(
  state: RoleMatchState,
  session: VoteSession,
  sheriffShotTargetId?: number
): { state: RoleMatchState; session: VoteSession; result: VoteResult } {
  assertSession(state, session);
  const totals = new Map<number, number>();
  for (const [voterIdText, targetId] of Object.entries(session.votes)) {
    const voterId = Number(voterIdText);
    const voter = state.players.find(p => p.telegramId === voterId);
    if (!voter || voter.state !== "alive") continue;
    const weight = voter.roleKey === "mayor" && voter.revealed ? 2 : 1;
    totals.set(targetId, (totals.get(targetId) ?? 0) + weight);
  }

  const ranked = [...totals.entries()]
    .map(([playerId, votes]) => ({ playerId, votes }))
    .sort((a, b) => b.votes - a.votes || a.playerId - b.playerId);
  const highest = ranked[0]?.votes ?? 0;
  const tied = highest > 0 ? ranked.filter(item => item.votes === highest) : [];
  const nextSession: VoteSession = { ...session, resolved: true };

  if (tied.length !== 1) {
    const tiedPlayerIds = tied.map(item => item.playerId);
    state.events.push({ type: tied.length > 1 ? "vote_tie" : "vote_no_ballots", detail: tiedPlayerIds.join(",") });
    return {
      state,
      session: nextSession,
      result: {
        tiedPlayerIds,
        totals: ranked,
        message: tied.length > 1
          ? "آرای نهایی برابر شد؛ در این روز کسی اعدام نمی‌شود."
          : "هیچ رأی معتبری ثبت نشد؛ امروز کسی اعدام نمی‌شود."
      }
    };
  }

  const executedPlayerId = tied[0]!.playerId;
  resolveExecution(state, executedPlayerId, sheriffShotTargetId);
  state.events.push({ type: "vote_resolved", targetId: executedPlayerId, detail: String(highest) });
  return {
    state,
    session: nextSession,
    result: {
      executedPlayerId,
      tiedPlayerIds: [],
      totals: ranked,
      message: state.finished && state.winnerFaction === "hypocrite"
        ? "منافق با رأی مردم به هدف خود رسید و بازی را برد."
        : `بازیکن شماره ${executedPlayerId} با ${highest} رأی در معرض اجرای حکم قرار گرفت.`
    }
  };
}
