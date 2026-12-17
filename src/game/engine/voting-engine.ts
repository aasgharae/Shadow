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
  savedByPrince?: number;
  tiedPlayerIds: number[];
  totals: Array<{ playerId: number; votes: number }>;
  message: string;
}

/** Starts the daily vote unless the Pacifist has already cancelled it. Returns false when cancelled. */
export function beginVoting(state: RoleMatchState): boolean {
  if (state.finished || state.phase !== "day") throw new Error("Voting can only start during the day");
  if (state.pacifistCancelledDay === state.day) {
    state.events.push({ type: "daily_vote_cancelled", detail: "pacifist" });
    return false;
  }
  state.phase = "voting";
  state.events.push({ type: "voting_started", detail: String(state.day) });
  return true;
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

  const targetId = tied[0]!.playerId;
  resolveExecution(state, targetId, sheriffShotTargetId);
  state.events.push({ type: "vote_resolved", targetId, detail: String(highest) });
  const targetAfter = state.players.find(p => p.telegramId === targetId);
  const savedByPrince = targetAfter?.roleKey === "prince" && targetAfter.state === "alive" &&
    state.events.some(event => event.type === "prince_saved" && event.targetId === targetId);
  const hypocriteWon = state.finished && state.winnerIds.includes(targetId) &&
    state.players.find(p => p.telegramId === targetId)?.roleKey === "hypocrite";
  return {
    state,
    session: nextSession,
    result: {
      ...(savedByPrince ? { savedByPrince: targetId } : { executedPlayerId: targetId }),
      tiedPlayerIds: [],
      totals: ranked,
      message: hypocriteWon
        ? "منافق با رأی مردم به هدف خود رسید و بازی را برد."
        : savedByPrince
          ? `شاهزاده با ${highest} رأی در خطر اعدام قرار گرفت، اما برای نخستین بار از حکم جان سالم به در برد.`
          : `بازیکن شماره ${targetId} با ${highest} رأی اعدام شد.`
    }
  };
}
