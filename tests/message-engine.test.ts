import { describe, expect, it } from "vitest";
import { buildDawnReport, buildDeathReport } from "../src/game/engine/message-engine.js";
import { createRoleMatch, startRoleMatch, type RolePlayer } from "../src/game/engine/role-engine.js";

const p = (id: number, role: RolePlayer["roleKey"], faction: RolePlayer["factionKey"]): RolePlayer =>
  ({ telegramId: id, state: "alive", roleKey: role, factionKey: faction });

describe("public dawn report", () => {
  it("reveals role and actual attacker for each death", () => {
    const state = startRoleMatch(createRoleMatch("dawn", [
      p(1, "werewolf", "wolves"), p(2, "detective", "village"),
      p(3, "king_of_fire", "fire_ice"), p(4, "villager", "village")
    ]));
    state.nightEventStart = 0;
    state.events.push(
      { type: "death", targetId: 2, detail: "wolf_attack" },
      { type: "death", targetId: 4, detail: "arson" }
    );
    const report = buildDawnReport(state, { 2: "آرمان", 4: "سارا" });
    expect(report.deathCount).toBe(2);
    expect(report.text).toContain("کارآگاه");
    expect(report.text).toContain("تیم گرگ‌ها");
    expect(report.text).toContain("پادشاه آتش");
    expect(report.text).toContain("سارا");
  });

  it("does not reveal visits or failed attacks as deaths", () => {
    const state = startRoleMatch(createRoleMatch("quiet", [p(1, "villager", "village")]));
    state.nightEventStart = 0;
    state.events.push({ type: "visit", actorId: 1, targetId: 1 });
    const report = buildDawnReport(state, {});
    expect(report.deathCount).toBe(0);
    expect(report.text).toContain("هیچ‌کس");
  });

  it("deduplicates duplicate death events for one player", () => {
    const state = startRoleMatch(createRoleMatch("duplicate", [p(1, "villager", "village")]));
    state.nightEventStart = 0;
    state.events.push(
      { type: "death", targetId: 1, detail: "wolf_attack" },
      { type: "death", targetId: 1, detail: "arson" }
    );
    expect(buildDawnReport(state, { 1: "آرمان" }).deathCount).toBe(1);
  });
  it("builds a daytime execution bulletin with role and cause", () => {
    const state = startRoleMatch(createRoleMatch("day-report", [
      p(1, "villager", "village"), p(2, "sheriff", "village"), p(3, "gunslinger", "village")
    ]));
    state.events.push({ type: "death", targetId: 2, detail: "execution" }, { type: "death", targetId: 1, detail: "sheriff_last_shot" });
    const report = buildDeathReport(state, { 1: "آرمان", 2: "سارا" }, 0, "گزارش مرگ‌های روز");
    expect(report.deathCount).toBe(2);
    expect(report.text).toContain("کلانتر");
    expect(report.text).toContain("آخرین گلوله کلانتر");
    expect(report.text).toContain("رأی بازیکنان روستا");
  });
});
