import { describe, expect, it } from "vitest";
import { beginQueuedNight, queueNightAction, resolveNightActionQueue } from "../src/game/engine/night-resolution.js";
import { createRoleMatch, startRoleMatch, type RolePlayer } from "../src/game/engine/role-engine.js";

const p=(id:number,role:RolePlayer["roleKey"],faction:RolePlayer["factionKey"]):RolePlayer=>({telegramId:id,state:"alive",roleKey:role,factionKey:faction});

describe("queued night resolution",()=>{
  it("collects actions before applying effects",()=>{
    const initial=startRoleMatch(createRoleMatch("queued",[p(1,"werewolf","wolves"),p(2,"villager","village")]));
    const {state,queue}=beginQueuedNight(initial);
    const next=queueNightAction(state,queue,{kind:"wolf_attack",actorId:1,targetId:2});
    expect(next.actions).toHaveLength(1);
    expect(state.players[1]?.state).toBe("alive");
    const resolved=resolveNightActionQueue(state,next);
    expect(resolved.players[1]?.state).toBe("dead");
  });

  it("resolves Sleepwalker before previously submitted attacks",()=>{
    const initial=startRoleMatch(createRoleMatch("sleep",[p(1,"werewolf","wolves"),p(2,"sleepwalker","village"),p(3,"villager","village")]));
    const {state,queue}=beginQueuedNight(initial);
    let next=queueNightAction(state,queue,{kind:"wolf_attack",actorId:1,targetId:3});
    next=queueNightAction(state,next,{kind:"sleep",actorId:2});
    const resolved=resolveNightActionQueue(state,next);
    expect(resolved.players[2]?.state).toBe("alive");
    expect(resolved.events.some(e=>e.type==="night_actions_cancelled")).toBe(true);
    expect(resolved.events.some(e=>e.type==="night_action_cancelled"&&e.actorId===1)).toBe(true);
  });

  it("resolves Ice Queen freeze before the frozen player's queued ability",()=>{
    const initial=startRoleMatch(createRoleMatch("freeze",[p(1,"ice_queen","fire_ice"),p(2,"werewolf","wolves"),p(3,"villager","village")]));
    const {state,queue}=beginQueuedNight(initial);
    let next=queueNightAction(state,queue,{kind:"wolf_attack",actorId:2,targetId:3});
    next=queueNightAction(state,next,{kind:"freeze",actorId:1,targetId:2});
    const resolved=resolveNightActionQueue(state,next);
    expect(resolved.players[2]?.state).toBe("alive");
    expect(resolved.events.some(e=>e.type==="night_action_cancelled"&&e.actorId===2)).toBe(true);
  });

  it("does not mutate the source state while resolving",()=>{
    const initial=startRoleMatch(createRoleMatch("atomic",[p(1,"werewolf","wolves"),p(2,"villager","village")]));
    const {state,queue}=beginQueuedNight(initial);
    const next=queueNightAction(state,queue,{kind:"wolf_attack",actorId:1,targetId:2});
    resolveNightActionQueue(state,next);
    expect(state.players[1]?.state).toBe("alive");
  });
  it("lets Shadow Rider redirect a wolf attack to the chosen player",()=>{
    const initial=startRoleMatch(createRoleMatch("soul-wolf",[p(1,"werewolf","wolves"),p(2,"shadow_rider","vampire_slayers"),p(3,"villager","village")]));
    const {state,queue}=beginQueuedNight(initial);
    let next=queueNightAction(state,queue,{kind:"wolf_attack",actorId:1,targetId:2});
    next=queueNightAction(state,next,{kind:"soul_exchange",actorId:2,targetId:3});
    const resolved=resolveNightActionQueue(state,next);
    expect(resolved.players[1]?.state).toBe("alive");
    expect(resolved.players[2]?.state).toBe("dead");
    expect(resolved.events.some(e=>e.type==="death"&&e.targetId===3&&e.detail==="shadow_rider_soul_exchange")).toBe(true);
  });

  it("does not give Shadow Rider the Legendary Killer's wolf retaliation",()=>{
    const initial=startRoleMatch(createRoleMatch("soul-no-redirect",[p(1,"werewolf","wolves"),p(2,"shadow_rider","vampire_slayers")]));
    const {state,queue}=beginQueuedNight(initial);
    const next=queueNightAction(state,queue,{kind:"wolf_attack",actorId:1,targetId:2});
    const resolved=resolveNightActionQueue(state,next);
    expect(resolved.players[1]?.state).toBe("alive");
    expect(resolved.players[1]?.roleKey).toBe("werewolf");
    expect(resolved.players[1]?.state).toBe("alive");
    expect(resolved.players[2]?.state).toBe("dead");
  });
  it("redirects a vampire team's attack when Shadow Rider has armed soul exchange",()=>{
    const initial=startRoleMatch(createRoleMatch("soul-vampire",[p(1,"vampire","vampires"),p(2,"shadow_rider","vampire_slayers"),p(3,"villager","village")]));
    const {state,queue}=beginQueuedNight(initial);
    let next=queueNightAction(state,queue,{kind:"vampire_attack",actorId:1,targetId:2});
    next=queueNightAction(state,next,{kind:"soul_exchange",actorId:2,targetId:3});
    const resolved=resolveNightActionQueue(state,next);
    expect(resolved.players[1]?.state).toBe("alive");
    expect(resolved.players[2]?.state).toBe("dead");
    expect(resolved.events.some(e=>e.type==="death"&&e.targetId===3&&e.detail==="shadow_rider_soul_exchange")).toBe(true);
  });
});
