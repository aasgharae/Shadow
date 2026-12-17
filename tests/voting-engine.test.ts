import { describe, expect, it } from "vitest";
import { createRoleMatch, startRoleMatch, type RolePlayer } from "../src/game/engine/role-engine.js";
import { beginVoting, castVote, openVote, resolveVote } from "../src/game/engine/voting-engine.js";

const p = (id: number, role: RolePlayer["roleKey"], faction: RolePlayer["factionKey"]): RolePlayer =>
  ({ telegramId: id, state: "alive", roleKey: role, factionKey: faction });

function votingMatch(players: RolePlayer[]) {
  const state = startRoleMatch(createRoleMatch("vote-test", players));
  state.phase = "voting";
  return state;
}

describe("private voting engine", () => {

  it("cancels the day's voting when Pacifist declared before it starts", () => {
    const state = votingMatch([p(1, "pacifist", "village"), p(2, "villager", "village")]);
    state.phase = "day";
    state.pacifistCancelledDay = state.day;
    expect(beginVoting(state)).toBe(false);
    expect(state.phase).toBe("day");
    expect(state.events.some(event => event.type === "daily_vote_cancelled")).toBe(true);
  });

  it("starts voting normally when Pacifist has not cancelled the day", () => {
    const state = votingMatch([p(1, "villager", "village"), p(2, "villager", "village")]);
    state.phase = "day";
    expect(beginVoting(state)).toBe(true);
    expect(state.phase).toBe("voting");
  });

  it("counts a declared Mayor's ballot twice", () => {
    const state = votingMatch([p(1, "mayor", "village"), p(2, "villager", "village"), p(3, "villager", "village")]);
    state.players[0]!.revealed = true;
    let session = openVote(state);
    session = castVote(state, session, 1, 3);
    session = castVote(state, session, 2, 3);
    const resolved = resolveVote(state, session);
    expect(resolved.result.executedPlayerId).toBe(3);
    expect(resolved.result.totals[0]?.votes).toBe(3);
  });

  it("rejects a second ballot from the same player", () => {
    const state = votingMatch([p(1, "villager", "village"), p(2, "villager", "village")]);
    let session = openVote(state);
    session = castVote(state, session, 1, 2);
    expect(() => castVote(state, session, 1, 2)).toThrow(/already voted/);
  });

  it("does not execute anyone when the highest vote is tied", () => {
    const state = votingMatch([p(1, "villager", "village"), p(2, "villager", "village"), p(3, "villager", "village")]);
    let session = openVote(state);
    session = castVote(state, session, 1, 2);
    session = castVote(state, session, 3, 1);
    const resolved = resolveVote(state, session);
    expect(resolved.result.executedPlayerId).toBeUndefined();
    expect(state.players.every(player => player.state === "alive")).toBe(true);
  });


  it("saves the Prince from the first execution vote", () => {
    const state = votingMatch([p(1, "prince", "village"), p(2, "villager", "village")]);
    let session = openVote(state);
    session = castVote(state, session, 2, 1);
    const resolved = resolveVote(state, session);
    expect(resolved.result.savedByPrince).toBe(1);
    expect(resolved.result.executedPlayerId).toBeUndefined();
    expect(state.players[0]?.state).toBe("alive");
  });

  it("awards the Hypocrite victory when they are executed by vote", () => {
    const state = votingMatch([p(1, "hypocrite", "hypocrite"), p(2, "villager", "village")]);
    let session = openVote(state);
    session = castVote(state, session, 2, 1);
    const resolved = resolveVote(state, session);
    expect(resolved.state.finished).toBe(true);
    expect(resolved.state.winnerIds).toContain(1);
  });
});
