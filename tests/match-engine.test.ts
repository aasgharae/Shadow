import { describe, expect, it } from "vitest";
import { canJoinMatch, assertCanVote } from "../src/game/engine/match-engine.js";
import type { MatchPlayer } from "../src/game/domain/types.js";

const player = (telegramId: number, state: MatchPlayer["state"] = "alive"): MatchPlayer => ({
  telegramId, state, roleKey: null, factionKey: null
});

describe("match engine foundation", () => {
  it("enforces the 45-player cap", () => {
    const players = Array.from({ length: 45 }, (_, i) => player(i + 1));
    expect(canJoinMatch(players, 100)).toBe(false);
  });

  it("allows a player to join below the cap", () => {
    expect(canJoinMatch([player(1)], 2)).toBe(true);
  });

  it("does not allow observers to vote", () => {
    expect(() => assertCanVote(player(1, "observer"), "voting")).toThrow();
  });

  it("does not allow voting outside a vote phase", () => {
    expect(() => assertCanVote(player(1), "night")).toThrow();
  });
});