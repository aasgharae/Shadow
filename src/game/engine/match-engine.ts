import { MAX_PLAYERS_PER_MATCH, type MatchPlayer } from "../domain/types.js";

export function canJoinMatch(players: readonly MatchPlayer[], telegramId: number): boolean {
  if (players.some((player) => player.telegramId === telegramId && player.state !== "left")) return false;
  return players.filter((player) => player.state !== "left").length < MAX_PLAYERS_PER_MATCH;
}

export function assertCanVote(player: MatchPlayer, phase: string): void {
  if (player.state !== "alive") throw new Error("Only living players may vote");
  if (phase !== "voting" && phase !== "trial") throw new Error("Voting is not open in this phase");
}