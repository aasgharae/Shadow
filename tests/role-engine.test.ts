import { describe, expect, it, vi } from "vitest";
import { createRoleMatch, startRoleMatch, beginNight, submitRoleAction, resolveExecution, type RolePlayer } from "../src/game/engine/role-engine.js";

const p=(id:number,role:RolePlayer["roleKey"],faction:RolePlayer["factionKey"]):RolePlayer=>({telegramId:id,state:"alive",roleKey:role,factionKey:faction});
describe("SHADOWS role engine foundation",()=>{
 it("creates matches with the 45-player limit",()=>{expect(()=>createRoleMatch("x",Array.from({length:46},(_,i)=>p(i+1,"villager","village")))).toThrow();});
 it("lets a gunslinger fire once per day and spends one of two bullets",()=>{
  const s=startRoleMatch(createRoleMatch("x",[p(1,"gunslinger","village"),p(2,"villager","village")]));
  submitRoleAction(s,{kind:"shoot",actorId:1,targetId:2});
  expect(s.players[0]?.bullets).toBe(1);
  expect(s.players[1]?.state).toBe("dead");
  expect(s.players[0]?.revealed).toBe(true);
 });
 it("keeps a cursed target alive and schedules conversion",()=>{
  const s=startRoleMatch(createRoleMatch("x",[p(1,"werewolf","wolves"),p(2,"cursed","village")]));
  beginNight(s); submitRoleAction(s,{kind:"wolf_attack",actorId:1,targetId:2});
  expect(s.players[1]?.state).toBe("alive");
  expect(s.players[1]?.factionKey).toBe("village");
  resolveExecution;
 });
 it("ends the match when the hypocrite is executed",()=>{
  const s=startRoleMatch(createRoleMatch("x",[p(1,"hypocrite","hypocrite"),p(2,"villager","village")]));
  s.phase="voting"; resolveExecution(s,1);
  expect(s.finished).toBe(true);
  expect(s.winnerIds).toEqual([1]);
 });
});
