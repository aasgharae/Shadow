import { ROLE_DEFINITIONS, type RoleKey, type FactionKey } from "./role-engine.js";

export interface RoleSlot { roleKey: RoleKey; factionKey: FactionKey }
export interface DistributionOptions { seed?: number; includeOptionalVillageRoles?: boolean }
export const ROLE_UNLOCKS: Readonly<Partial<Record<RoleKey, number>>> = {
  alpha_wolf: 10, hunter: 13, cult_leader: 13, cultist: 13,
  legendary_killer: 20, shadow_rider: 20, king_of_fire: 25, ice_queen: 30,
  original_vampire: 35, vampire: 35
};
const VILLAGE_POOL: RoleKey[] = [
  "gunslinger","blacksmith","goddess_of_love","troublemaker","villager","cursed","drunk",
  "guardian_angel","traitor_villager","sleepwalker","pacifist","prostitute","seer",
  "detective","hunter","mayor","prince","wild_child","gravedigger"
];
const WOLF_POOL: RoleKey[] = ["werewolf","wolf_cub","x_wolf","alpha_wolf","witch"];
const INDEPENDENTS: RoleKey[] = ["legendary_killer","shadow_rider","king_of_fire","ice_queen","original_vampire","vampire","hypocrite"];

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
function shuffle<T>(items: T[], random: () => number): T[] {
  const result=[...items];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j]!,result[i]!];}
  return result;
}
function slot(roleKey: RoleKey): RoleSlot { return {roleKey,factionKey:ROLE_DEFINITIONS[roleKey].faction}; }

/**
 * Builds a conservative baseline roster. Unlock thresholds mean "eligible", not guaranteed.
 * At most one serial killer and one arsonist are selected; cult starts with a leader
 * and two cultists at 13+ players. Vampire roles unlock at 35+. Wolf count scales with lobby size.
 */
export function buildRoleDistribution(playerCount: number, options: DistributionOptions = {}): RoleSlot[] {
  if(!Number.isInteger(playerCount)||playerCount<6||playerCount>45) throw new Error("Player count must be between 6 and 45");
  const random=seededRandom(options.seed ?? 1);
  const roster: RoleSlot[]=[];
  const wolfCount=Math.max(1,Math.floor(playerCount/4));
  const wolves: RoleKey[]=[];
  if(playerCount>=10) wolves.push("alpha_wolf");
  wolves.push("werewolf");
  const optionalWolfRoles=shuffle(
    ["wolf_cub","x_wolf","witch",...(playerCount>=10?["queen_of_forest" as RoleKey]:[])] as RoleKey[],
    random
  );
  while(wolves.length<wolfCount) wolves.push(optionalWolfRoles.shift() ?? "werewolf");
  for(const role of wolves.slice(0,wolfCount)) roster.push(slot(role));

  roster.push(slot("sheriff"));
  if(playerCount>=13) { roster.push(slot("hunter"),slot("cult_leader"),slot("cultist"),slot("cultist")); }
  if(playerCount>=20) roster.push(slot("legendary_killer"),slot("shadow_rider"));
  if(playerCount>=25) roster.push(slot("king_of_fire"));
  if(playerCount>=30) roster.push(slot("ice_queen"));
  if(playerCount>=35) roster.push(slot("original_vampire"),slot("vampire"));

  const optional=shuffle(VILLAGE_POOL.filter(r=>r!=="hunter" && r!=="villager"),random);
  const remaining=playerCount-roster.length;
  for(const role of optional.slice(0,Math.max(0,remaining-1))) roster.push(slot(role));
  while(roster.length<playerCount) roster.push(slot("villager"));
  if(roster.length>playerCount) throw new Error("Role distribution overflow");
  return shuffle(roster,random);
}
export function roleUnlocksAt(role: RoleKey): number { return ROLE_UNLOCKS[role] ?? 6; }
export function getRoleUnlockSummary(): Array<{role:RoleKey; minimumPlayers:number}> {
  return Object.entries(ROLE_UNLOCKS).map(([role,minimumPlayers])=>({role:role as RoleKey,minimumPlayers:minimumPlayers!}));
}
