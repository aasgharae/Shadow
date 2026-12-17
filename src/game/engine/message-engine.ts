import { ROLE_DEFINITIONS, type RoleMatchState, type RoleEvent, type RolePlayer } from "./role-engine.js";

export interface DawnReportEntry {
  playerId: number;
  displayName: string;
  roleName: string;
  cause: string;
  attacker: string;
  narrative: string;
}

export interface DawnReport {
  text: string;
  deaths: DawnReportEntry[];
  deathCount: number;
  attackerGroups: string[];
}

const CAUSE_TEXT: Record<string, { attacker: string; narrative: (name: string) => string }> = {
  wolf_attack: { attacker: "تیم گرگ‌ها", narrative: n => `شب گذشته گرگ‌ها به روستا حمله کردند و جسد ${n} در خانه‌اش پیدا شد.` },
  legendary_killer: { attacker: "قاتل افسانه‌ای", narrative: n => `شب گذشته قاتل افسانه‌ای به سراغ ${n} رفت و جسد او صبح در خانه‌اش پیدا شد.` },
  serial_killer: { attacker: "قاتل افسانه‌ای", narrative: n => `شب گذشته قاتل افسانه‌ای ${n} را به قتل رساند.` },
  vampire_attack: { attacker: "تیم خون‌آشام‌ها", narrative: n => `شب گذشته خون‌آشام‌ها به خانه ${n} رفتند و جسد او پیدا شد.` },
  vampires_attacked_killer: { attacker: "تیم خون‌آشام‌ها", narrative: n => `در درگیری خون‌آشام‌ها با قاتل، ${n} جان خود را از دست داد.` },
  arson: { attacker: "پادشاه آتش", narrative: n => `شب گذشته خانه ${n} در شعله‌های آتش سوخت و جسد او میان خاکسترها پیدا شد.` },
  gunslinger: { attacker: "تفنگدار", narrative: n => `در جریان روز، تفنگدار به ${n} شلیک کرد و او جان باخت.` },
  execution: { attacker: "رأی بازیکنان روستا", narrative: n => `${n} با رأی بازیکنان از بازی خارج شد و حکم اعدام او اجرا شد.` },
  sheriff_last_shot: { attacker: "آخرین گلوله کلانتر", narrative: n => `آخرین گلوله کلانتر به ${n} اصابت کرد و او جان باخت.` },
  lover_grief: { attacker: "اندوه از دست دادن معشوق", narrative: n => `${n} پس از مرگ معشوقش از شدت اندوه جان باخت.` },
  guardian_protected_wolf: { attacker: "پیامد محافظت از گرگ", narrative: n => `${n} هنگام تلاش برای محافظت از یک گرگ جان خود را از دست داد.` },
  hunter_visited_serial_killer: { attacker: "قاتل افسانه‌ای", narrative: n => `${n} در جریان رویارویی با قاتل افسانه‌ای کشته شد.` },
  queen_forest_curse: { attacker: "نفرین ملکه جنگل", narrative: n => `نفرین جنگل جان ${n} را گرفت.` },
  cult_invitation_backlash: { attacker: "پیامد دعوت فرقه", narrative: n => `${n} هنگام تلاش فرقه برای جذب یک هدف خطرناک جان باخت.` },
  cult_invitation_to_original_vampire: { attacker: "ومپایر اصیل", narrative: n => `${n} هنگام تلاش برای جذب ومپایر اصیل کشته شد.` },
  prostitute_visited_killer: { attacker: "میزبان قاتل", narrative: n => `${n} پس از ورود به خانه یک قاتل، دیگر بازنگشت.` }
};

CAUSE_TEXT.shadow_rider_soul_exchange = { attacker: "سایه‌سوار (تبادل روح)", narrative: n => `حمله‌ای که متوجه ${n} بود، با تبادل روح سایه‌سوار به سوی او منحرف شد و جانش را گرفت.` };
CAUSE_TEXT.serial_killer_defense = { attacker: "دفاع قاتل افسانه‌ای در برابر گرگ‌ها", narrative: n => `${n} در واکنش دفاعی قاتل افسانه‌ای کشته شد.` };
CAUSE_TEXT.original_vampire_defense = { attacker: "دفاع ومپایر اصیل", narrative: n => `${n} در دفاع مرگبار ومپایر اصیل جان باخت.` };
CAUSE_TEXT.shadow_rider_soul_exchange = { attacker: "تبادل روح سایه‌سوار", narrative: n => `حمله‌ای که به سوی ${n} منحرف شده بود، جان او را گرفت.` };

const DEFAULT_CAUSE = { attacker: "عامل نامشخص", narrative: (n: string) => `جسد ${n} صبح پیدا شد.` };

function getDeaths(state: RoleMatchState, fromEventIndex = state.nightEventStart ?? 0): RoleEvent[] {
  return state.events.slice(fromEventIndex).filter(e => e.type === "death" && e.targetId !== undefined);
}

function getPlayer(state: RoleMatchState, id: number): RolePlayer | undefined {
  return state.players.find(p => p.telegramId === id);
}

/** Builds one public dawn bulletin. Only actual death-causing events are disclosed;
 * visits, failed attacks, investigations and non-fatal actions remain secret. */
export function buildDawnReport(
  state: RoleMatchState,
  displayNames: Readonly<Record<number, string>>,
  fromEventIndex = state.nightEventStart ?? 0
): DawnReport {
  const deaths = getDeaths(state, fromEventIndex);
  const seen = new Set<number>();
  const entries: DawnReportEntry[] = [];

  for (const event of deaths) {
    const id = event.targetId!;
    if (seen.has(id)) continue;
    seen.add(id);
    const victim = getPlayer(state, id);
    if (!victim) continue;
    const name = displayNames[id] ?? `بازیکن ${id}`;
    const cause = event.detail ?? "unknown";
    const source = CAUSE_TEXT[cause] ?? DEFAULT_CAUSE;
    const roleName = ROLE_DEFINITIONS[victim.roleKey].name;
    const person = `${roleName} عزیز، ${name}`;
    entries.push({
      playerId: id,
      displayName: name,
      roleName,
      cause,
      attacker: source.attacker,
      narrative: source.narrative(person)
    });
  }

  if (entries.length === 0) {
    return { text: heading === "🌅 گزارش سپیده‌دم" ? "🌅 شب گذشته هیچ‌کس جان خود را از دست نداد. روستا با آرامش بیدار شد." : `${heading}\nهیچ‌کس در این مرحله جان خود را از دست نداد.`, deaths: [], deathCount: 0, attackerGroups: [] };
  }

  const sections = entries.map((entry, index) =>
    `${index + 1}. ${entry.narrative}\nنقش افشاشده: ${entry.roleName}\nعامل مرگ: ${entry.attacker}\nنتیجه: کشته‌شده در جریان بازی.`
  );
  const groups = [...new Set(entries.map(e => e.attacker))];
  const summary = `📊 خلاصه\nتعداد کشته‌شدگان: ${entries.length}\nعاملان مرگ: ${groups.join("، ")}`;
  return {
    text: `${heading}\n\n${heading === "🌅 گزارش سپیده‌دم" ? "شب گذشته روستا شاهد شبی خونین بود. با طلوع آفتاب، اجساد قربانیان پیدا شدند." : "گزارش رسمی مرگ‌های ثبت‌شده در این مرحله."}\n\n${sections.join("\n\n")}\n\n${summary}`,
    deaths: entries,
    deathCount: entries.length,
    attackerGroups: groups
  };
}
\n\nexport function buildDawnReport(\n  state: RoleMatchState,\n  displayNames: Readonly<Record<number, string>>,\n  fromEventIndex = state.nightEventStart ?? 0\n): DawnReport {\n  return buildDeathReport(state, displayNames, fromEventIndex, "🌅 گزارش سپیده‌دم");\n}\n