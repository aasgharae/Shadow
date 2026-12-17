import type { MatchPlayer } from "../domain/types.js";

export type FactionKey = "village" | "wolves" | "cult" | "serial_killer" | "hypocrite" | "arsonist" | "fire_ice" | "vampires" | "vampire_slayers";
export type RoleKey =
  | "gunslinger" | "blacksmith" | "goddess_of_love" | "troublemaker" | "villager"
  | "cursed" | "drunk" | "guardian_angel" | "traitor_villager" | "sleepwalker"
  | "pacifist" | "prostitute" | "seer" | "detective" | "hunter" | "mayor"
  | "prince" | "wild_child" | "gravedigger"
  | "alpha_wolf" | "x_wolf" | "witch" | "werewolf" | "wolf_cub"
  | "serial_killer" | "cult_leader" | "cultist" | "hypocrite" | "arsonist"
  | "sheriff" | "queen_of_forest" | "ice_queen" | "king_of_fire"
  | "original_vampire" | "vampire" | "legendary_killer" | "shadow_rider";

export type GamePhase = "setup" | "day" | "voting" | "night" | "finished";
export interface RolePlayer extends Omit<MatchPlayer, "roleKey" | "factionKey"> {
  roleKey: RoleKey;
  factionKey: FactionKey;
  loverId?: number;
  modelId?: number;
  revealed?: boolean;
  bullets?: number;
  princeSaved?: boolean;
  oilOnHome?: boolean;
  pendingWolfJoin?: boolean;
  jailedUntilNight?: number;
  frozenUntilNight?: number;
  soulExchangeUsed?: boolean;
  sheriffBulletUsed?: boolean;
  alphaConversionUsed?: boolean;
  queenCursePending?: boolean;
  jailed?: boolean;
  conversionChance?: number;
  soulExchangeTargetId?: number;
  cultJoinedAt?: number;
}
export interface RoleMatchState {
  id: string;
  phase: GamePhase;
  day: number;
  night: number;
  players: RolePlayer[];
  usedAbilities: string[];
  events: RoleEvent[];
  winnerIds: number[];
  winnerFaction?: FactionKey | "lovers" | "hypocrite";
  finished: boolean;
  wolfCubRevengeNight?: number;
  queenCurseNight?: number;
  randomSeed: number;
  wolfAttackTargets?: number[];
  wolvesPoisonedUntilNight?: number;
  protectedTargetId?: number;
  pacifistCancelledDay?: number;
  nightEventStart?: number;
}
export interface RoleEvent {
  type: string;
  actorId?: number;
  targetId?: number;
  detail?: string;
}
export type RoleAction =
  | { kind: "shoot"; actorId: number; targetId: number }
  | { kind: "blacksmith"; actorId: number }
  | { kind: "choose_lovers"; actorId: number; firstId: number; secondId: number }
  | { kind: "sleep"; actorId: number }
  | { kind: "protect"; actorId: number; targetId: number }
  | { kind: "visit"; actorId: number; targetId: number }
  | { kind: "inspect"; actorId: number; targetId: number }
  | { kind: "hunt"; actorId: number; targetId: number }
  | { kind: "ignite"; actorId: number }
  | { kind: "oil"; actorId: number; targetId: number }
  | { kind: "wolf_attack"; actorId: number; targetId: number }
  | { kind: "cult_invite"; actorId: number; targetId: number }
  | { kind: "select_model"; actorId: number; targetId: number }
  | { kind: "declare_mayor"; actorId: number }
  | { kind: "declare_troublemaker"; actorId: number }
  | { kind: "pacify"; actorId: number }
  | { kind: "vote"; actorId: number; targetId: number }
  | { kind: "freeze"; actorId: number; targetId: number }
  | { kind: "soul_exchange"; actorId: number; targetId: number }
  | { kind: "killer_attack"; actorId: number; targetId: number }
  | { kind: "vampire_visit"; actorId: number; targetId: number }
  | { kind: "vampire_attack"; actorId: number; targetId: number }
  | { kind: "convert"; actorId: number; targetId: number };

export const ROLE_DEFINITIONS: Readonly<Record<RoleKey, { faction: FactionKey; name: string }>> = {
  gunslinger:{faction:"village",name:"تفنگدار"}, blacksmith:{faction:"village",name:"آهنگر"},
  goddess_of_love:{faction:"village",name:"الهه عشق"}, troublemaker:{faction:"village",name:"دردسرساز"},
  villager:{faction:"village",name:"روستایی"}, cursed:{faction:"village",name:"نفرین‌شده"},
  drunk:{faction:"village",name:"مست"}, guardian_angel:{faction:"village",name:"فرشته نگهبان"},
  traitor_villager:{faction:"village",name:"خائن روستا"}, sleepwalker:{faction:"village",name:"خواب‌گذار"},
  pacifist:{faction:"village",name:"صلح‌گرا"}, prostitute:{faction:"village",name:"فاحشه"},
  seer:{faction:"village",name:"پیشگو"}, detective:{faction:"village",name:"کارآگاه"},
  hunter:{faction:"village",name:"شکارچی"}, mayor:{faction:"village",name:"کدخدا"},
  prince:{faction:"village",name:"شاهزاده"}, wild_child:{faction:"village",name:"بچه وحشی"},
  gravedigger:{faction:"village",name:"گورکن"}, alpha_wolf:{faction:"wolves",name:"گرگ آلفا"},
  x_wolf:{faction:"wolves",name:"گرگ ایکس"}, witch:{faction:"wolves",name:"جادوگر"},
  werewolf:{faction:"wolves",name:"گرگ معمولی"}, wolf_cub:{faction:"wolves",name:"توله گرگ"},
  serial_killer:{faction:"serial_killer",name:"قاتل زنجیره‌ای"},
  cult_leader:{faction:"cult",name:"رئیس فرقه"}, cultist:{faction:"cult",name:"فرقه‌گرا"},
  hypocrite:{faction:"hypocrite",name:"منافق"}, arsonist:{faction:"fire_ice",name:"پادشاه آتش"},
  sheriff:{faction:"village",name:"کلانتر"}, queen_of_forest:{faction:"wolves",name:"ملکه جنگل"},
  ice_queen:{faction:"fire_ice",name:"ملکه یخ"}, king_of_fire:{faction:"fire_ice",name:"پادشاه آتش"},
  original_vampire:{faction:"vampires",name:"ومپایر اصیل"}, vampire:{faction:"vampires",name:"ومپایر"},
  legendary_killer:{faction:"vampire_slayers",name:"قاتل افسانه‌ای"}, shadow_rider:{faction:"vampire_slayers",name:"سایه‌سوار"}
};

const alive = (p: RolePlayer) => p.state === "alive";
const once = (s: RoleMatchState, key: string) => s.usedAbilities.includes(key);
const mark = (s: RoleMatchState, key: string) => { s.usedAbilities.push(key); };
const player = (s: RoleMatchState, id: number) => s.players.find(p => p.telegramId === id);
const living = (s: RoleMatchState) => s.players.filter(alive);
function random(s: RoleMatchState): number { s.randomSeed=(Math.imul(s.randomSeed,1664525)+1013904223)>>>0; return s.randomSeed/4294967296; }
const isWolf = (p: RolePlayer) => p.factionKey === "wolves" && p.roleKey !== "witch";

function kill(s: RoleMatchState, victim: RolePlayer, cause: string): void {
  if (!alive(victim)) return;
  if((cause==="wolf_attack"||cause==="legendary_killer"||cause==="serial_killer") && s.protectedTargetId===victim.telegramId){s.events.push({type:"attack_blocked_by_guardian",targetId:victim.telegramId,detail:cause});return;}
  const redirectable = ["wolf_attack","legendary_killer","serial_killer","vampire_attack","gunslinger","arson"].includes(cause);
  if (victim.roleKey === "shadow_rider" && redirectable && victim.soulExchangeTargetId !== undefined) {
    const redirected = player(s, victim.soulExchangeTargetId);
    delete victim.soulExchangeTargetId;
    if (redirected && alive(redirected) && redirected.telegramId !== victim.telegramId) {
      s.events.push({type:"soul_exchange_triggered",actorId:victim.telegramId,targetId:redirected.telegramId,detail:cause});
      kill(s, redirected, "shadow_rider_soul_exchange");
      return;
    }
  }
  victim.state = "dead";
  s.events.push({type:"death",targetId:victim.telegramId,detail:cause});
  if (victim.loverId !== undefined) {
    const lover = player(s, victim.loverId);
    if (lover && alive(lover)) kill(s, lover, "lover_grief");
  }
  if (victim.roleKey === "wolf_cub") { s.wolfCubRevengeNight=s.night+1; s.events.push({type:"wolf_cub_revenge",detail:"next_night_two_kills"}); }
  if (victim.roleKey === "queen_of_forest") { s.queenCurseNight=s.night+1; s.events.push({type:"queen_forest_curse",detail:"first_night_after_death_all_visitors_die"}); }
  if (victim.roleKey === "legendary_killer") { const heir=living(s).find(p=>p.roleKey==="shadow_rider"); if(heir){heir.roleKey="legendary_killer";heir.factionKey="vampire_slayers";s.events.push({type:"shadow_rider_inherited_killer",targetId:heir.telegramId,detail:"all_legendary_killer_abilities"});} }
  if (victim.roleKey === "sheriff") { const original=living(s).find(p=>p.roleKey==="original_vampire"); if(original){original.jailed=false;s.events.push({type:"original_vampire_released",targetId:original.telegramId});} }
  if (victim.roleKey === "original_vampire") { const heir=living(s).find(p=>p.roleKey==="vampire"); if(heir){heir.conversionChance=0.2;s.events.push({type:"vampire_inherited_conversion",targetId:heir.telegramId,detail:"20_percent"});} }
  for(const child of living(s).filter(p=>p.roleKey==="wild_child"&&p.modelId===victim.telegramId)){child.roleKey="werewolf";child.factionKey="wolves";s.events.push({type:"wild_child_became_wolf",targetId:child.telegramId});}
  if(victim.factionKey==="wolves") resolveVillageConversion(s);
}
function end(s: RoleMatchState, faction: FactionKey | "lovers" | "hypocrite", ids: number[]): void {
  if (s.finished) return;
  s.finished = true; s.phase = "finished"; s.winnerFaction = faction;
  const winners = new Set(ids);
  if (["wolves", "cult", "fire_ice", "vampires", "vampire_slayers"].includes(faction)) {
    for (const member of s.players) if (member.factionKey === faction) winners.add(member.telegramId);
  }
  for (const id of [...winners]) {
    const member = player(s, id);
    if (member?.loverId !== undefined) winners.add(member.loverId);
  }
  s.winnerIds = [...winners];
  s.events.push({type:"match_finished",detail:String(faction)});
}
function checkLastStanding(s: RoleMatchState): void {
  const alivePlayers = living(s);
  const teamFactions: FactionKey[] = ["wolves", "cult", "fire_ice", "vampires", "vampire_slayers"];
  if (alivePlayers.length > 0 && alivePlayers.every(p => p.factionKey === alivePlayers[0]!.factionKey) && teamFactions.includes(alivePlayers[0]!.factionKey)) {
    end(s, alivePlayers[0]!.factionKey, alivePlayers.map(p => p.telegramId));
    return;
  }
  if (alivePlayers.length === 1) {
    const last = alivePlayers[0]!;
    if (last.loverId !== undefined) {
      const lover = player(s,last.loverId);
      if (lover && lover.state === "dead") end(s,"lovers",[last.telegramId,lover.telegramId]);
      else end(s,last.factionKey,[last.telegramId]);
    } else if(last.factionKey==="fire_ice"){end(s,"fire_ice",s.players.filter(p=>p.factionKey==="fire_ice").map(p=>p.telegramId));}
    else end(s,last.factionKey,[last.telegramId]);
  }
}
function resolveVillageConversion(s: RoleMatchState): void {
  const wolvesAlive = living(s).some(p => p.factionKey === "wolves");
  if (!wolvesAlive) for (const p of living(s)) if (p.roleKey === "traitor_villager") {
    p.roleKey = "werewolf"; p.factionKey = "wolves";
    s.events.push({type:"faction_changed",targetId:p.telegramId,detail:"traitor_to_wolf"});
  }
}
export function createRoleMatch(id: string, players: RolePlayer[], seed = 1): RoleMatchState {
  if (players.length > 45) throw new Error("A match cannot exceed 45 players");
  if (new Set(players.map(p=>p.telegramId)).size !== players.length) throw new Error("Duplicate player");
  return {id,phase:"setup",day:0,night:0,players:players.map(p=>{const initialized:RolePlayer={...p,bullets:p.roleKey==="gunslinger"?2:p.bullets??0,jailed:p.roleKey==="original_vampire"};if(p.roleKey==="original_vampire")initialized.conversionChance=0.4;return initialized;}),usedAbilities:[],events:[],winnerIds:[],finished:false,wolfAttackTargets:[],randomSeed:seed>>>0};
}
export function startRoleMatch(s: RoleMatchState): RoleMatchState {
  if (s.phase !== "setup") throw new Error("Match already started");
  s.phase="day"; s.day=1;
  return s;
}
export function submitRoleAction(s: RoleMatchState, a: RoleAction): RoleMatchState {
  if (s.finished) throw new Error("Match is finished");
  const actor=player(s,a.actorId);
  if (!actor || !alive(actor)) throw new Error("Only living players may act");
  if(actor.roleKey==="original_vampire" && actor.jailed) throw new Error("Original vampire is imprisoned until the sheriff dies");
  const targetId = "targetId" in a ? a.targetId : undefined;
  const target = targetId === undefined ? undefined : player(s,targetId);
  if (targetId !== undefined && (!target || !alive(target) || target.telegramId===actor.telegramId)) throw new Error("Invalid target");
  const useKey=(ability:string)=>`${s.id}:${actor.telegramId}:${ability}`;
  if (s.phase === "night" && actor.frozenUntilNight !== undefined && actor.frozenUntilNight >= s.night) throw new Error("Player is frozen this night");
  if(s.phase==="night" && s.events.some(e=>e.type==="global_sleep") && a.kind!=="sleep") throw new Error("All night actions are cancelled by Sleepwalker");
  if(s.phase==="night" && actor.factionKey==="wolves" && s.events.some(e=>e.type==="wolves_silenced")) throw new Error("Blacksmith has disabled the wolf team this night");
  if(s.phase==="night" && actor.factionKey==="wolves" && s.wolvesPoisonedUntilNight!==undefined && s.night<=s.wolvesPoisonedUntilNight) throw new Error("The wolf team is poisoned this night");
  switch(a.kind) {
    case "shoot":
      if(s.phase!=="day"||actor.roleKey!=="gunslinger"||actor.bullets!<=0||once(s,useKey("shoot:"+s.day))) throw new Error("Shooting unavailable");
      actor.bullets!--; mark(s,useKey("shoot:"+s.day)); actor.revealed=true;
      kill(s,target!,"gunslinger"); s.events.push({type:"gunslinger_revealed",actorId:actor.telegramId}); break;
    case "blacksmith":
      if(s.phase!=="day"||actor.roleKey!=="blacksmith"||once(s,useKey("blacksmith"))) throw new Error("Blacksmith unavailable");
      mark(s,useKey("blacksmith")); s.events.push({type:"wolves_silenced",actorId:actor.telegramId,detail:"next_night_all_wolf_abilities"}); break;
    case "choose_lovers":
      if(actor.roleKey!=="goddess_of_love"||s.phase!=="setup"||a.firstId===a.secondId||once(s,useKey("lovers"))) throw new Error("Lover selection unavailable");
      { const x=player(s,a.firstId),y=player(s,a.secondId); if(!x||!y||!alive(x)||!alive(y)) throw new Error("Invalid lovers"); x.loverId=y.telegramId; y.loverId=x.telegramId; mark(s,useKey("lovers")); } break;
    case "sleep":
      if(s.phase!=="night"||actor.roleKey!=="sleepwalker"||once(s,useKey("sleep"))) throw new Error("Sleep ability unavailable");
      mark(s,useKey("sleep")); s.events.push({type:"global_sleep",detail:"cancel_all_night_actions"}); break;
    case "freeze":
      if(s.phase!=="night"||actor.roleKey!=="ice_queen") throw new Error("Freeze unavailable");
      target!.frozenUntilNight=s.night; s.events.push({type:"player_frozen",actorId:actor.telegramId,targetId:a.targetId}); break;
    case "soul_exchange":
      if(s.phase!=="night"||actor.roleKey!=="shadow_rider") throw new Error("Soul exchange unavailable");
      actor.soulExchangeTargetId=a.targetId;
      s.events.push({type:"soul_exchange_armed",actorId:actor.telegramId,targetId:a.targetId}); break;
    case "killer_attack":
      if(s.phase!=="night"||!["legendary_killer","shadow_rider"].includes(actor.roleKey)) throw new Error("Killer attack unavailable");
      if(target!.roleKey==="sheriff" && !target!.sheriffBulletUsed){target!.sheriffBulletUsed=true;kill(s,target!,"legendary_killer");if(random(s)<0.5&&random(s)<0.5)kill(s,actor,"sheriff_last_shot");}
      else kill(s,target!,"legendary_killer"); break;
    case "vampire_visit":
      if(s.phase!=="night"||actor.roleKey!=="vampire") throw new Error("Vampire visit unavailable");
      if(target!.roleKey==="sheriff") {
        kill(s,target!,"vampire_attack");
        const ordinaryVampires=living(s).filter(p=>p.roleKey==="vampire"&&p.telegramId!==actor.telegramId);
        const victim=ordinaryVampires[Math.floor(random(s)*ordinaryVampires.length)];
        if(victim) kill(s,victim,"sheriff_last_shot");
      } else if(random(s)<0.3) kill(s,target!,"vampire_attack");
      else s.events.push({type:"vampire_blood_drank",actorId:actor.telegramId,targetId:a.targetId,detail:"target_forgets_events_of_this_night"});
      break;
    case "vampire_attack":
      if(s.phase!=="night"||actor.roleKey!=="vampire"||!["legendary_killer","shadow_rider"].includes(target!.roleKey)) throw new Error("Vampire attack unavailable");
      if(target!.roleKey==="shadow_rider" && target!.soulExchangeTargetId!==undefined) kill(s,target!,"vampire_attack");
      else {const victims=living(s).filter(p=>p.roleKey==="vampire");const victim=victims[Math.floor(random(s)*victims.length)];if(victim)kill(s,victim,"vampires_attacked_killer");} break;
    case "protect":
      if(s.phase!=="night"||actor.roleKey!=="guardian_angel") throw new Error("Protection unavailable");
      if(target!.factionKey==="wolves" && random(s)<0.5){kill(s,actor,"guardian_protected_wolf");s.events.push({type:"guardian_died_visiting_wolf",actorId:actor.telegramId,targetId:a.targetId});}
      else {s.protectedTargetId=target!.telegramId;if(target!.oilOnHome){target!.oilOnHome=false;s.events.push({type:"oil_cleared",actorId:actor.telegramId,targetId:a.targetId});}s.events.push({type:"protection",actorId:actor.telegramId,targetId:a.targetId});} break;
    case "convert":
      if(s.phase!=="night"||!["original_vampire","vampire"].includes(actor.roleKey)||actor.jailed) throw new Error("Vampire conversion unavailable");
      if(target!.factionKey==="vampires") throw new Error("Target is already a vampire");
      if(random(s)<(actor.conversionChance??0)){target!.roleKey="vampire";target!.factionKey="vampires";s.events.push({type:"player_converted_to_vampire",actorId:actor.telegramId,targetId:a.targetId});}
      else s.events.push({type:"vampire_conversion_failed",actorId:actor.telegramId,targetId:a.targetId}); break;
    case "oil":
      if(s.phase!=="night"||(actor.roleKey!=="arsonist"&&actor.roleKey!=="king_of_fire")) throw new Error("Oil action unavailable");
      target!.oilOnHome=true; s.events.push({type:"oiled_home",actorId:actor.telegramId,targetId:a.targetId}); break;
    case "ignite":
      if(s.phase!=="night"||(actor.roleKey!=="arsonist"&&actor.roleKey!=="king_of_fire")) throw new Error("Ignition unavailable");
      { const oiled=s.players.filter(p=>p.oilOnHome&&alive(p)); for(const p of oiled) kill(s,p,"arson"); for(const p of s.players) p.oilOnHome=false; s.events.push({type:"fire_resolved",actorId:actor.telegramId,detail:String(oiled.length)}); } break;
    case "wolf_attack":
      if(s.phase!=="night"||!isWolf(actor)) throw new Error("Wolf attack unavailable");
      if(s.events.some(e=>e.type==="wolves_silenced") || (s.wolvesPoisonedUntilNight!==undefined && s.night<=s.wolvesPoisonedUntilNight)) throw new Error("Wolf abilities are disabled this night");
      {const targets=s.wolfAttackTargets??[];const limit=s.wolfCubRevengeNight===s.night?2:1;if(targets.includes(a.targetId)||targets.length>=limit)throw new Error("Wolf pack has used its attack limit");targets.push(a.targetId);s.wolfAttackTargets=targets;}
      if(target!.roleKey==="shadow_rider") kill(s,target!,"wolf_attack");
      else if(target!.roleKey==="sheriff") { kill(s,target!,"wolf_attack"); kill(s,actor,"sheriff_last_shot"); }
      else if(target!.roleKey==="original_vampire") { const alpha=living(s).find(p=>p.roleKey==="alpha_wolf"); for(const wolf of living(s).filter(p=>p.factionKey==="wolves"&&p.roleKey!=="alpha_wolf")) kill(s,wolf,"original_vampire_defense"); if(alpha&&random(s)<0.2) kill(s,alpha,"original_vampire_defense"); else kill(s,target!,"wolf_attack"); }
      else if(target!.roleKey==="vampire"){kill(s,target!,"wolf_attack");}
      else if(target!.roleKey==="cursed"){target!.pendingWolfJoin=true;s.events.push({type:"cursed_marked",targetId:target!.telegramId});}
      else if(target!.roleKey==="drunk"){s.wolvesPoisonedUntilNight=s.night+1;s.events.push({type:"wolves_poisoned",detail:"pack_attack_blocked_next_night"});}
      else if((actor.roleKey==="alpha_wolf"||actor.roleKey==="queen_of_forest") && (actor.roleKey!=="queen_of_forest"||!living(s).some(p=>p.roleKey==="alpha_wolf")) && random(s)<(actor.roleKey==="alpha_wolf"?0.2:0.1)) {
        target!.pendingWolfJoin=true; s.events.push({type:"wolf_conversion_pending",actorId:actor.telegramId,targetId:target!.telegramId,detail:"join_next_night"});
      }
      else if(["serial_killer","legendary_killer"].includes(target!.roleKey)){
        const wolves=living(s).filter(isWolf).sort((x,y)=>["werewolf","wolf_cub","x_wolf","alpha_wolf"].indexOf(x.roleKey)-["werewolf","wolf_cub","x_wolf","alpha_wolf"].indexOf(y.roleKey));
        if(random(s)<0.1) kill(s,target!,"wolf_attack"); else if(wolves[0]) kill(s,wolves[0],"serial_killer_defense");
      } else kill(s,target!,"wolf_attack");
      break;
    case "inspect":
      if(!["seer","detective","witch"].includes(actor.roleKey)) throw new Error("Investigation unavailable");
      if(actor.roleKey==="seer"&&s.phase!=="night") throw new Error("Seer investigates at night");
      if(actor.roleKey==="detective"&&s.phase!=="day") throw new Error("Detective investigates during the day");
      s.events.push({type:"inspection",actorId:actor.telegramId,targetId:a.targetId,detail:target!.roleKey==="x_wolf"&&actor.roleKey==="seer"?"villager":target!.roleKey});
      if(actor.roleKey==="detective"&&random(s)<0.4)s.events.push({type:"detective_exposed_to_wolves",actorId:actor.telegramId}); break;
    case "visit":
      if(actor.roleKey==="prostitute") { if(s.phase!=="day") throw new Error("Prostitute visits during the day"); if(target!.factionKey==="wolves"||target!.roleKey==="legendary_killer"||target!.roleKey==="shadow_rider"||target!.roleKey==="serial_killer") kill(s,actor,"prostitute_visited_killer"); else s.events.push({type:"visit",actorId:actor.telegramId,targetId:a.targetId}); }
      else if(actor.roleKey==="gravedigger" && s.phase==="night") s.events.push({type:"gravedigger_visit",actorId:actor.telegramId,targetId:a.targetId});
      else throw new Error("Visit unavailable"); break;
    case "hunt":
      if(actor.roleKey!=="hunter"||s.phase!=="night") throw new Error("Hunt unavailable");
      if(["serial_killer","legendary_killer","shadow_rider"].includes(target!.roleKey)) kill(s,actor,"hunter_visited_serial_killer");
      else s.events.push({type:"cult_check",actorId:actor.telegramId,targetId:a.targetId,detail:target!.factionKey==="cult"?"cult":"unknown"});
      break;
    case "select_model":
      if(actor.roleKey!=="wild_child"||s.phase!=="setup"||once(s,useKey("model"))) throw new Error("Model selection unavailable");
      if(!target) throw new Error("Invalid model"); actor.modelId=target.telegramId; mark(s,useKey("model")); break;
    case "declare_mayor":
      if(actor.roleKey!=="mayor"||s.phase!=="day") throw new Error("Mayor declaration unavailable");
      actor.revealed=true; s.events.push({type:"mayor_declared",actorId:actor.telegramId}); break;
    case "declare_troublemaker":
      if(actor.roleKey!=="troublemaker"||s.phase!=="day"||once(s,useKey("troublemaker"))) throw new Error("Troublemaker unavailable");
      mark(s,useKey("troublemaker")); s.events.push({type:"troublemaker_activated",actorId:actor.telegramId,detail:"two_day_votes"}); break;
    case "pacify":
      if(actor.roleKey!=="pacifist"||s.phase!=="day"||once(s,useKey("pacify"))) throw new Error("Pacifist ability unavailable: it can be used once before voting starts");
      mark(s,useKey("pacify"));
      s.pacifistCancelledDay=s.day;
      s.events.push({type:"pacifist_cancelled_daily_vote",actorId:actor.telegramId,detail:"once_per_match_before_voting"});
      break;
    case "cult_invite":
      if(actor.factionKey!=="cult"||!["cult_leader","cultist"].includes(actor.roleKey)||s.phase!=="night"||!living(s).some(p=>p.roleKey==="cult_leader")) throw new Error("Cult invitation unavailable");
      if(target!.roleKey==="original_vampire") {
        if(random(s)<0.5) kill(s,actor,"cult_invitation_to_original_vampire");
        else { actor.roleKey="vampire"; actor.factionKey="vampires"; s.events.push({type:"cultist_became_vampire",targetId:actor.telegramId}); }
      } else if(["werewolf","alpha_wolf","queen_of_forest","x_wolf","serial_killer","legendary_killer","shadow_rider","hunter"].includes(target!.roleKey)) {
        const cultists=living(s).filter(p=>p.roleKey==="cultist");
        const newest=cultists.sort((x,y)=>(y.cultJoinedAt??-1)-(x.cultJoinedAt??-1));
        const victim=target!.roleKey==="hunter" ? newest[0] : cultists[Math.floor(random(s)*cultists.length)];
        if(victim) kill(s,victim,"cult_invitation_backlash");
      } else {
        target!.factionKey="cult"; target!.roleKey="cultist"; target!.cultJoinedAt=s.events.length;
        s.events.push({type:"cult_member_recruited",actorId:actor.telegramId,targetId:target!.telegramId});
      }
      break;
    case "vote":
      if(s.phase!=="voting") throw new Error("Voting is closed");
      s.events.push({type:"vote",actorId:actor.telegramId,targetId:a.targetId,detail:actor.roleKey==="mayor"&&actor.revealed?"2":"1"}); break;
  }
  if(s.phase==="night") s.events.push({type:"night_action",actorId:actor.telegramId,detail:a.kind});
  return s;
}
export function beginNight(s: RoleMatchState): RoleMatchState { if(s.finished||s.phase!=="day") throw new Error("Cannot begin night"); s.phase="night"; s.night++; s.wolfAttackTargets=[]; delete s.protectedTargetId; s.nightEventStart=s.events.length; return s; }
export function resolveNight(s: RoleMatchState): RoleMatchState {
  if(s.phase!=="night") throw new Error("Not night phase");
  const nightEvents=s.events.slice(s.nightEventStart??0);
  if(s.queenCurseNight===s.night){const visitors=[...new Set(nightEvents.filter(e=>e.type==="night_action"&&e.actorId!==undefined).map(e=>e.actorId!))];for(const id of visitors){const visitor=player(s,id);if(visitor&&alive(visitor))kill(s,visitor,"queen_forest_curse");}delete s.queenCurseNight;}
  const events=s.events.filter(e=>e.type==="global_sleep"||e.type==="wolves_silenced"||e.type==="cursed_marked");
  if(events.some(e=>e.type==="global_sleep")) s.events.push({type:"night_actions_cancelled"});
  else {
    for(const p of s.players) if(p.pendingWolfJoin&&alive(p)){p.pendingWolfJoin=false;p.factionKey="wolves";p.roleKey="werewolf";s.events.push({type:"faction_changed",targetId:p.telegramId,detail:"cursed_to_wolf"});}
  }
  s.events=s.events.filter(e=>e.type!=="global_sleep"&&e.type!=="wolves_silenced"&&e.type!=="cursed_marked");
  if(s.wolfCubRevengeNight!==undefined && s.night>=s.wolfCubRevengeNight) delete s.wolfCubRevengeNight;
  resolveVillageConversion(s); checkLastStanding(s);
  if(!s.finished){s.phase="day";s.day++;}
  return s;
}
export function resolveExecution(s: RoleMatchState, targetId: number, sheriffShotTargetId?: number): RoleMatchState {
  if(s.phase!=="voting") throw new Error("Not voting phase");
  const target=player(s,targetId); if(!target||!alive(target)) throw new Error("Invalid execution target");
  if(s.pacifistCancelledDay===s.day){s.events.push({type:"execution_prevented_by_pacifist",targetId});return s;}
  if (target.roleKey === "sheriff" && !target.sheriffBulletUsed && sheriffShotTargetId === undefined) throw new Error("Sheriff must choose a final-shot target before execution");
  if(target.roleKey==="hypocrite"){
    const ids=[target.telegramId]; if(target.loverId!==undefined) ids.push(target.loverId);
    end(s,ids.length>1?"lovers":"hypocrite",ids); return s;
  }
  if(target.roleKey==="prince"&&!target.princeSaved){target.princeSaved=true;s.events.push({type:"prince_saved",targetId});}
  else { kill(s,target,"execution"); if(target.roleKey==="sheriff" && !target.sheriffBulletUsed && sheriffShotTargetId!==undefined){const shot=player(s,sheriffShotTargetId);if(shot&&alive(shot)&&shot.telegramId!==target.telegramId){target.sheriffBulletUsed=true;kill(s,shot,"sheriff_last_shot");}} }
  checkLastStanding(s); if (!s.finished) s.phase = "day"; return s;
}
