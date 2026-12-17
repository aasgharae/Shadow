import {
  beginNight,
  resolveNight,
  submitRoleAction,
  type RoleAction,
  type RoleMatchState
} from "./role-engine.js";

export interface NightActionQueue {
  matchId: string;
  night: number;
  actions: RoleAction[];
  resolved: boolean;
}

const PRIORITY: Record<RoleAction["kind"], number> = {
  sleep: 0,
  freeze: 1,
  soul_exchange: 2,
  protect: 3,
  oil: 4,
  convert: 5,
  vampire_visit: 6,
  cult_invite: 7,
  inspect: 8,
  hunt: 9,
  visit: 10,
  wolf_attack: 11,
  killer_attack: 12,
  vampire_attack: 13,
  ignite: 14,
  blacksmith: 15,
  choose_lovers: 16,
  shoot: 17,
  declare_mayor: 18,
  declare_troublemaker: 19,
  pacify: 20,
  select_model: 21,
  vote: 22
};

export function createNightActionQueue(state: RoleMatchState): NightActionQueue {
  if (state.phase !== "night") throw new Error("Night action queue requires night phase");
  return { matchId: state.id, night: state.night, actions: [], resolved: false };
}

/**
 * Collects night intents without applying their effects. The resolver later processes
 * control effects (sleep/freeze/protection/redirection) before attacks and ignition.
 */
export function queueNightAction(
  state: RoleMatchState,
  queue: NightActionQueue,
  action: RoleAction
): NightActionQueue {
  if (queue.resolved) throw new Error("Night action queue is already resolved");
  if (state.phase !== "night" || queue.matchId !== state.id || queue.night !== state.night) {
    throw new Error("Night action queue does not match the active night");
  }
  const actor = state.players.find(p => p.telegramId === action.actorId);
  if (!actor || actor.state !== "alive") throw new Error("Only living players may queue an action");
  if ("targetId" in action) {
    const target = state.players.find(p => p.telegramId === action.targetId);
    if (!target || target.state !== "alive" || target.telegramId === actor.telegramId) throw new Error("Invalid night-action target");
  }
  if (queue.actions.some(existing =>
    existing.actorId === action.actorId && existing.kind === action.kind
  )) throw new Error("This player has already queued this ability tonight");
  return { ...queue, actions: [...queue.actions, action] };
}

/**
 * Applies the collected intents in deterministic priority order on a draft state.
 * Failed/cancelled actions are recorded and do not leave a partially-mutated live state.
 */
function chooseTeamTargets(state: RoleMatchState, actions: RoleAction[], limit: number): number[] {
  const counts = new Map<number, number>();
  for (const action of actions) {
    if ("targetId" in action) counts.set(action.targetId, (counts.get(action.targetId) ?? 0) + 1);
  }
  const selected: number[] = [];
  while (selected.length < limit && counts.size > 0) {
    const highest = Math.max(...counts.values());
    const tied = [...counts.entries()].filter(([, votes]) => votes === highest).map(([id]) => id).sort((a,b)=>a-b);
    state.randomSeed = (Math.imul(state.randomSeed, 1664525) + 1013904223) >>> 0;
    const winner = tied[state.randomSeed % tied.length]!;
    selected.push(winner);
    counts.delete(winner);
  }
  return selected;
}

function recordCancelled(state: RoleMatchState, action: RoleAction, error: unknown): void {
  state.events.push({
    type: "night_action_cancelled",
    actorId: action.actorId,
    detail: error instanceof Error ? error.message : "action_rejected"
  });
}

export function resolveNightActionQueue(
  state: RoleMatchState,
  queue: NightActionQueue
): RoleMatchState {
  if (queue.resolved) throw new Error("Night action queue is already resolved");
  if (state.phase !== "night" || queue.matchId !== state.id || queue.night !== state.night) {
    throw new Error("Night action queue does not match the active night");
  }

  const draft = structuredClone(state) as RoleMatchState;
  const ordered = [...queue.actions].sort((a, b) =>
    PRIORITY[a.kind] - PRIORITY[b.kind] || a.actorId - b.actorId
  );

  let wolfPackResolved = false;
  let vampireTeamAttackResolved = false;
  for (const action of ordered) {
    if (action.kind === "wolf_attack") {
      if (wolfPackResolved) continue;
      wolfPackResolved = true;
      const wolfBallots = queue.actions.filter((item): item is Extract<RoleAction, {kind:"wolf_attack"}> => item.kind === "wolf_attack");
      for (const ballot of wolfBallots) {
        const voter = draft.players.find(p => p.telegramId === ballot.actorId);
        if (!voter || voter.state !== "alive") recordCancelled(draft, ballot, "actor_not_alive");
        else if (voter.frozenUntilNight !== undefined && voter.frozenUntilNight >= draft.night) recordCancelled(draft, ballot, "Player is frozen this night");
      }
      const ballots = wolfBallots.filter(item => {
        const voter = draft.players.find(p => p.telegramId === item.actorId);
        return voter?.state === "alive" && voter.factionKey === "wolves" && voter.roleKey !== "witch" &&
          !(voter.frozenUntilNight !== undefined && voter.frozenUntilNight >= draft.night);
      });
      const limit = draft.wolfCubRevengeNight === draft.night ? 2 : 1;
      const targets = chooseTeamTargets(draft, ballots, limit);
      for (const targetId of targets) {
        const actor = ballots.map(item => draft.players.find(p => p.telegramId === item.actorId))
          .find((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate && candidate.state === "alive" && candidate.factionKey === "wolves" && candidate.roleKey !== "witch"));
        if (!actor) break;
        try { submitRoleAction(draft, {kind:"wolf_attack",actorId:actor.telegramId,targetId}); }
        catch (error) { recordCancelled(draft, {kind:"wolf_attack",actorId:actor.telegramId,targetId}, error); }
      }
      continue;
    }
    if (action.kind === "vampire_attack") {
      if (vampireTeamAttackResolved) continue;
      vampireTeamAttackResolved = true;
      const vampireBallots = queue.actions.filter((item): item is Extract<RoleAction, {kind:"vampire_attack"}> => item.kind === "vampire_attack");
      for (const ballot of vampireBallots) {
        const voter = draft.players.find(p => p.telegramId === ballot.actorId);
        if (!voter || voter.state !== "alive") recordCancelled(draft, ballot, "actor_not_alive");
        else if (voter.frozenUntilNight !== undefined && voter.frozenUntilNight >= draft.night) recordCancelled(draft, ballot, "Player is frozen this night");
      }
      const ballots = vampireBallots.filter(item => {
        const voter = draft.players.find(p => p.telegramId === item.actorId);
        return voter?.state === "alive" && voter.roleKey === "vampire" &&
          !(voter.frozenUntilNight !== undefined && voter.frozenUntilNight >= draft.night);
      });
      const [targetId] = chooseTeamTargets(draft, ballots, 1);
      const actor = ballots.map(item => draft.players.find(p => p.telegramId === item.actorId))
        .find((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate && candidate.state === "alive" && candidate.roleKey === "vampire"));
      if (targetId !== undefined && actor) {
        try { submitRoleAction(draft, {kind:"vampire_attack",actorId:actor.telegramId,targetId}); }
        catch (error) { recordCancelled(draft, {kind:"vampire_attack",actorId:actor.telegramId,targetId}, error); }
      }
      continue;
    }
    const actor = draft.players.find(p => p.telegramId === action.actorId);
    if (!actor || actor.state !== "alive") {
      recordCancelled(draft, action, "actor_not_alive");
      continue;
    }
    try { submitRoleAction(draft, action); }
    catch (error) { recordCancelled(draft, action, error); }
  }

  return resolveNight(draft);
}

/** Convenience helper for starting a new night and opening its action queue. */
export function beginQueuedNight(state: RoleMatchState): {
  state: RoleMatchState;
  queue: NightActionQueue;
} {
  const next = structuredClone(state) as RoleMatchState;
  beginNight(next);
  return { state: next, queue: createNightActionQueue(next) };
}
