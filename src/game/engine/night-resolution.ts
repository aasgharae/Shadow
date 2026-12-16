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
  if (queue.actions.some(existing =>
    existing.actorId === action.actorId &&
    existing.kind === action.kind &&
    action.kind !== "wolf_attack"
  )) throw new Error("This player has already queued this ability tonight");
  if (action.kind === "wolf_attack" && queue.actions.some(existing =>
    existing.kind === "wolf_attack" && "targetId" in existing && existing.targetId === action.targetId
  )) throw new Error("The wolf pack has already selected this target");
  return { ...queue, actions: [...queue.actions, action] };
}

/**
 * Applies the collected intents in deterministic priority order on a draft state.
 * Failed/cancelled actions are recorded and do not leave a partially-mutated live state.
 */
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

  for (const action of ordered) {
    const actor = draft.players.find(p => p.telegramId === action.actorId);
    if (!actor || actor.state !== "alive") {
      draft.events.push({ type: "night_action_cancelled", actorId: action.actorId, detail: "actor_not_alive" });
      continue;
    }
    try {
      submitRoleAction(draft, action);
    } catch (error) {
      draft.events.push({
        type: "night_action_cancelled",
        actorId: action.actorId,
        detail: error instanceof Error ? error.message : "action_rejected"
      });
    }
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
