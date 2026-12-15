export type PlayerState = "alive" | "dead" | "observer" | "left";
export type MatchStatus = "lobby" | "active" | "finished" | "cancelled";
export type MatchPhase = "registration" | "night" | "day" | "discussion" | "voting" | "trial" | "resolution";

export interface MatchPlayer {
  telegramId: number;
  state: PlayerState;
  roleKey: string | null;
  factionKey: string | null;
}

export interface MatchState {
  id: string;
  status: MatchStatus;
  phase: MatchPhase;
  players: readonly MatchPlayer[];
}

export const MAX_PLAYERS_PER_MATCH = 45;

export function canPlayerAct(player: MatchPlayer): boolean {
  return player.state === "alive";
}

export function moveToObserver(player: MatchPlayer): MatchPlayer {
  if (player.state !== "dead") throw new Error("Only a dead player can become an observer");
  return { ...player, state: "observer" };
}