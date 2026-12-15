# SHADOWS — Product Rules

## Experience
- Telegram only; text and inline keyboards.
- Group chat is the public stage: phase announcements, discussion, trials, public events, results.
- Private bot chat is the secret channel: role assignment, abilities, targeting, investigation reports, private votes, and alliance offers.
- The bot runs the match automatically; no human game master is required.

## Players and matches
- Maximum 45 players per match.
- A player must start the bot privately before joining.
- A group must be approved by the bot owner or an authorized bot admin.
- Approval is bound to the numeric Telegram `chat_id`.
- One active match per approved group.
- A dead player becomes an Observer and loses all action, vote, and alliance permissions.

## Persistent world
Persistent: profile, XP, badges, achievements, cosmetics, reputation/rank, faction statistics, and seasonal story progression.

Never transfer between matches: role, match power, inventory/equipment that affects balance, private information, temporary resources, or active alliances.

No pay-to-win. Future premium purchases may only provide cosmetic benefits.

## Role catalogue
The Persian role design catalogue is maintained in [ROLE_CATALOG.fa.md](ROLE_CATALOG.fa.md). It records the current role abilities and faction rules for:
- Village
- Werewolves
- Serial Killer
- Cult
- Hypocrite
- Arsonist

The catalogue is the design reference, not a claim that the abilities are already implemented. Several interactions and timing details are explicitly marked as unresolved and must be decided before implementation. Any approved change must be reflected in the catalogue, game data, engine, and automated tests.

## Still to design / implement
- Dynamic role distribution by player count (up to 45).
- Role and faction data model and ability execution engine.
- Night/day action ordering and conflict resolution.
- Phase durations and configurable scenarios.
- Final priority for simultaneous win conditions and tie handling.
- Observer visibility boundaries.
- Season structure and cosmetic reward rules.
