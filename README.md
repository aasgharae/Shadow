# SHADOWS

A text-first Telegram social deduction game built around secret roles, competing factions, alliances, betrayal, and persistent player progression.

**No Mini App, no web game UI.** Players interact through Telegram group messages and private bot chats with inline keyboards.

## Product rules currently locked

- Telegram groups are the public game stage; private bot chats handle secret roles, abilities, targeting, and votes.
- Maximum **45 players** per match.
- A player must open the bot privately with `/start` before joining a match.
- A group must be registered and explicitly approved by the bot owner or an authorized bot admin before it can host a match.
- Group approval is bound to the numeric Telegram `chat_id`, never to a display name or invite link.
- Each approved group may host at most one active match.
- Death moves a player to Observer status. Observers cannot vote, act, join alliances, or access secret information.
- Match-specific power and private information never carry into another match. Persistent profile, XP, badges, achievements, cosmetics, and seasonal history may carry over.
- No pay-to-win mechanics.

## Role design

The current Persian role catalogue and ability rules are documented in [docs/ROLE_CATALOG.fa.md](docs/ROLE_CATALOG.fa.md). The role engine, private ballot flow, queued night-action flow, and dawn death bulletin are being integrated on the `feature/role-engine` branch. This is still a development build, not a production-ready public game.

## Stack

- Node.js 22+ / TypeScript
- grammY (Telegram Bot API)
- Neon PostgreSQL
- Zod for environment validation
- Pino for structured logs
- Vitest for tests

PostgreSQL stores the active role state, vote session, and queued night actions. The current gameplay controls are deliberately explicit while phase durations and timeout policy are not yet finalized; do not treat these development commands as the final autonomous match scheduler.

## Quick start

1. Create a bot with [@BotFather](https://t.me/BotFather).
2. Copy `.env.example` to `.env` and set `BOT_TOKEN`, `DATABASE_URL`, and `BOT_OWNER_IDS`.
3. Install dependencies: `npm install`.
4. Apply the schema: `npm run db:migrate`.
5. Start in long-polling mode: `npm run dev`.
6. Open the bot privately and send `/start`.

## Group approval

1. A group admin adds the bot to the group.
2. A group admin sends `/register` in that group.
3. The bot verifies that the sender is a Telegram group administrator and records a **pending** request against the numeric `chat_id`.
4. The owner or an authorized bot admin reviews pending requests privately with `/pending_groups`.
5. Approval or rejection is performed privately with `/approve_group ID` or `/reject_group ID`.

A group is not playable until approved. A public username or private invite link is supplementary metadata only; neither grants approval.

## Current commands

- `/start`, `/help` — private bot onboarding and help
- `/register` — request group registration (group admins only)
- `/status` — show group registration state
- `/pending_groups` — list pending requests (bot admins only, private chat)\n- `/begin_vote` — open private daily ballots (group admin, approved group with an active match)\n- `/begin_night` — start the night and privately send role action buttons (group admin)\n- `/resolve_night` — resolve queued night actions and publish one dawn report (group admin)\n- `/actions` — reopen the current player’s private ability menu
- `/approve_group ID`, `/reject_group ID` — decide a request (bot admins only, private chat)

## Security notes

- Never put role names, secret actions, or private results in callback data.
- Telegram callback data is limited to 1–64 bytes; use opaque identifiers for future game actions.
- Private actions require the user to have started the bot.
- The role engine remains separate from the Telegram transport layer.\n- A player must have sent `/start` privately to receive ballot and ability keyboards.\n- The current phase controls are manually triggered by a group admin; automatic deadlines, missed-ballot policy, and restart-safe scheduling remain to be implemented.
- Important state belongs in PostgreSQL. Do not rely on process memory as the source of truth.
- Admin decisions and group registration changes are audited.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/PRODUCT_RULES.md](docs/PRODUCT_RULES.md), and [docs/ROLE_CATALOG.fa.md](docs/ROLE_CATALOG.fa.md).
