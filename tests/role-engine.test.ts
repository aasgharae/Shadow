import { describe, expect, it } from "vitest";
import { createRoleMatch, startRoleMatch, beginNight, submitRoleAction, resolveExecution, resolveNight, type RolePlayer } from "../src/game/engine/role-engine.js";

const p=(id:number,role:RolePlayer["roleKey"],faction:RolePlayer["factionKey"]):RolePlayer=>({telegramId:id,state:"alive",roleKey:role,factionKey:faction});

describe("SHADOWS role engine",()=>{
  it("enforces the 45-player cap",()=>{
    expect(()=>createRoleMatch("x",Array.from({length:46},(_,i)=>p(i+1,"villager","village")))).toThrow();
  });
  it("lets a gunslinger fire once per day and spends one of two bullets",()=>{
    const s=startRoleMatch(createRoleMatch("x",[p(1,"gunslinger","village"),p(2,"villager","village")]));
    submitRoleAction(s,{kind:"shoot",actorId:1,targetId:2});
    expect(s.players[0]?.bullets).toBe(1);
    expect(s.players[1]?.state).toBe("dead");
    expect(s.players[0]?.revealed).toBe(true);
  });
  it("keeps a cursed target alive and converts them after the attack night",()=>{
    const s=startRoleMatch(createRoleMatch("x",[p(1,"werewolf","wolves"),p(2,"cursed","village")]));
    beginNight(s); submitRoleAction(s,{kind:"wolf_attack",actorId:1,targetId:2});
    expect(s.players[1]?.state).toBe("alive");
    expect(s.players[1]?.factionKey).toBe("village");
    resolveNight(s);
    expect(s.players[1]?.factionKey).toBe("wolves");
  });
  it("ends the match when the hypocrite is executed",()=>{
    const s=startRoleMatch(createRoleMatch("x",[p(1,"hypocrite","hypocrite"),p(2,"villager","village")]));
    s.phase="voting"; resolveExecution(s,1);
    expect(s.finished).toBe(true);
    expect(s.winnerIds).toEqual([1]);
  });

  it("lets the Pacifist cancel the daily vote only once and before voting starts",()=>{
    const s=startRoleMatch(createRoleMatch("pacifist-once",[
      p(1,"pacifist","village"),p(2,"villager","village"),p(3,"villager","village")
    ]));
    submitRoleAction(s,{kind:"pacify",actorId:1});
    expect(s.pacifistCancelledDay).toBe(1);
    expect(()=>submitRoleAction(s,{kind:"pacify",actorId:1})).toThrow(/once/);
    s.day=2;
    expect(()=>submitRoleAction(s,{kind:"pacify",actorId:1})).toThrow(/once/);
  });

  it("does not allow the Pacifist to cancel after voting has begun",()=>{
    const s=startRoleMatch(createRoleMatch("pacifist-late",[
      p(1,"pacifist","village"),p(2,"villager","village")
    ]));
    s.phase="voting";
    expect(()=>submitRoleAction(s,{kind:"pacify",actorId:1})).toThrow(/before voting starts/);
  });

  it("keeps the Original Vampire imprisoned until the Sheriff dies",()=>{
    const s=startRoleMatch(createRoleMatch("v",[p(1,"original_vampire","vampires"),p(2,"sheriff","village"),p(3,"vampire","vampires"),p(4,"villager","village"),p(5,"villager","village")]));
    expect(()=>submitRoleAction(s,{kind:"convert",actorId:1,targetId:4})).toThrow();
    s.phase="voting"; resolveExecution(s,2,5);
    expect(s.players[0]?.jailed).toBe(false);
    s.phase="night";
    submitRoleAction(s,{kind:"convert",actorId:1,targetId:4});
    expect(s.players[3]?.factionKey).toBe("vampires");
  });
  it("lets Shadow Rider inherit every Legendary Killer ability",()=>{
    const s=startRoleMatch(createRoleMatch("h",[p(1,"legendary_killer","vampire_slayers"),p(2,"shadow_rider","vampire_slayers"),p(3,"villager","village")]));
    s.phase="voting"; resolveExecution(s,1);
    expect(s.players[1]?.roleKey).toBe("legendary_killer");
    expect(s.players[1]?.factionKey).toBe("vampire_slayers");
  });
  it("Ice Queen freezes a target for the current night",()=>{
    const s=startRoleMatch(createRoleMatch("i",[p(1,"ice_queen","fire_ice"),p(2,"werewolf","wolves"),p(3,"villager","village")]));
    beginNight(s); submitRoleAction(s,{kind:"freeze",actorId:1,targetId:2});
    expect(()=>submitRoleAction(s,{kind:"wolf_attack",actorId:2,targetId:3})).toThrow(/frozen/);
  });
  it("Guardian Angel blocks wolf attacks on the protected player",()=>{
    const s=startRoleMatch(createRoleMatch("g",[p(1,"guardian_angel","village"),p(2,"werewolf","wolves"),p(3,"villager","village")]));
    beginNight(s); submitRoleAction(s,{kind:"protect",actorId:1,targetId:3});
    submitRoleAction(s,{kind:"wolf_attack",actorId:2,targetId:3});
    expect(s.players[2]?.state).toBe("alive");
  });
  it("makes the Sheriff's single shot kill a random attacking wolf",()=>{
    const s=startRoleMatch(createRoleMatch("s",[p(1,"sheriff","village"),p(2,"werewolf","wolves"),p(3,"villager","village")]));
    beginNight(s); submitRoleAction(s,{kind:"wolf_attack",actorId:2,targetId:1});
    expect(s.players[0]?.state).toBe("dead");
    expect(s.players[1]?.state).toBe("dead");
  });
  it("limits the wolf-cub revenge to two attacks on the following night only",()=>{
    const s=startRoleMatch(createRoleMatch("c",[p(1,"werewolf","wolves"),p(2,"wolf_cub","wolves"),p(3,"villager","village"),p(4,"villager","village"),p(5,"villager","village"),p(6,"werewolf","wolves")]));
    s.phase="voting"; resolveExecution(s,2);
    beginNight(s);
    submitRoleAction(s,{kind:"wolf_attack",actorId:1,targetId:3});
    submitRoleAction(s,{kind:"wolf_attack",actorId:6,targetId:4});
    expect(()=>submitRoleAction(s,{kind:"wolf_attack",actorId:1,targetId:5})).toThrow(/limit/);
    resolveNight(s); beginNight(s);
    expect(()=>submitRoleAction(s,{kind:"wolf_attack",actorId:6,targetId:5})).not.toThrow();
  });

  it("allows a regular cultist to recruit while the leader is alive",()=>{
    const s=startRoleMatch(createRoleMatch("cult",[
      p(1,"cult_leader","cult"),p(2,"cultist","cult"),p(3,"villager","village"),p(4,"villager","village")
    ]));
    beginNight(s);
    submitRoleAction(s,{kind:"cult_invite",actorId:2,targetId:3});
    expect(s.players[2]?.roleKey).toBe("cultist");
    expect(s.players[2]?.factionKey).toBe("cult");
    expect(s.events.some(e=>e.type==="cult_member_recruited"&&e.targetId===3)).toBe(true);
  });

  it("lets the Hunter kill the newest cultist when the cult tries to recruit him",()=>{
    const s=startRoleMatch(createRoleMatch("hunter-cult",[
      p(1,"cult_leader","cult"),p(2,"cultist","cult"),p(3,"cultist","cult"),p(4,"hunter","village"),p(5,"villager","village")
    ]));
    s.players[1]!.cultJoinedAt=10;
    s.players[2]!.cultJoinedAt=20;
    beginNight(s);
    submitRoleAction(s,{kind:"cult_invite",actorId:2,targetId:4});
    expect(s.players[2]?.state).toBe("dead");
    expect(s.players[1]?.state).toBe("alive");
    expect(s.players[3]?.state).toBe("alive");
  });

  it("always kills the Sheriff when an ordinary Vampire attacks him",()=>{
    const s=startRoleMatch(createRoleMatch("vampire-sheriff",[
      p(1,"vampire","vampires"),p(2,"sheriff","village"),p(3,"vampire","vampires"),p(4,"villager","village"),p(5,"villager","village")
    ],500));
    beginNight(s);
    submitRoleAction(s,{kind:"vampire_visit",actorId:1,targetId:2});
    expect(s.players[1]?.state).toBe("dead");
    expect(s.players[2]?.state).toBe("dead");
  });

  it("applies the Forest Queen curse only on the first night after her death",()=>{
    const s=startRoleMatch(createRoleMatch("q",[p(1,"queen_of_forest","wolves"),p(2,"werewolf","wolves"),p(3,"villager","village"),p(4,"villager","village"),p(5,"werewolf","wolves")]));
    s.phase="voting"; resolveExecution(s,1);
    beginNight(s); submitRoleAction(s,{kind:"wolf_attack",actorId:2,targetId:3}); resolveNight(s);
    expect(s.players[1]?.state).toBe("dead");
    beginNight(s);
    expect(()=>submitRoleAction(s,{kind:"wolf_attack",actorId:5,targetId:4})).not.toThrow();
  });
});
