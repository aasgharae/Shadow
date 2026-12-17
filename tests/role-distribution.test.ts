import { describe, expect, it } from "vitest";
import { buildRoleDistribution } from "../src/game/engine/role-distribution.js";

describe("role distribution thresholds",()=>{
  it("rejects counts outside supported match size",()=>{
    expect(()=>buildRoleDistribution(5)).toThrow();
    expect(()=>buildRoleDistribution(46)).toThrow();
  });
  it("does not unlock alpha wolf before ten players",()=>{
    const roles=buildRoleDistribution(9,{seed:7}).map(x=>x.roleKey);
    expect(roles).not.toContain("alpha_wolf");
  });
  it("unlocks alpha wolf at ten players",()=>{
    const roles=buildRoleDistribution(10,{seed:7}).map(x=>x.roleKey);
    expect(roles).toContain("alpha_wolf");
  });
  it("unlocks hunter and cult at thirteen players",()=>{
    const roles=buildRoleDistribution(13,{seed:7}).map(x=>x.roleKey);
    expect(roles).toContain("hunter");
    expect(roles).toContain("cult_leader");
    expect(roles.filter(r=>r==="cultist")).toHaveLength(2);
  });
  it("unlocks serial killer at twenty players and arsonist at twenty-five",()=>{
    expect(buildRoleDistribution(19,{seed:7}).map(x=>x.roleKey)).not.toContain("legendary_killer");
    expect(buildRoleDistribution(20,{seed:7}).map(x=>x.roleKey)).toContain("legendary_killer");
    expect(buildRoleDistribution(20,{seed:7}).map(x=>x.roleKey)).toContain("shadow_rider");
    expect(buildRoleDistribution(25,{seed:7}).map(x=>x.roleKey)).toContain("king_of_fire");
    expect(buildRoleDistribution(25,{seed:7}).map(x=>x.roleKey)).not.toContain("ice_queen");
    expect(buildRoleDistribution(29,{seed:7}).map(x=>x.roleKey)).not.toContain("ice_queen");
    expect(buildRoleDistribution(30,{seed:7}).map(x=>x.roleKey)).toContain("ice_queen");
    expect(buildRoleDistribution(34,{seed:7}).map(x=>x.roleKey)).not.toContain("original_vampire");
    expect(buildRoleDistribution(35,{seed:7}).map(x=>x.roleKey)).toContain("original_vampire");
    expect(buildRoleDistribution(35,{seed:7}).map(x=>x.roleKey)).toContain("vampire");
  });
  it("includes the sheriff in every match",()=>{
    for(let n=6;n<=45;n++) expect(buildRoleDistribution(n,{seed:n}).map(x=>x.roleKey)).toContain("sheriff");
  });
  it("always returns exactly one slot per player",()=>{
    for(let n=6;n<=45;n++) expect(buildRoleDistribution(n,{seed:n})).toHaveLength(n);
  });
});
