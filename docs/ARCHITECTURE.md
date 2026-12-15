# Architecture

## Initial shape: modular monolith

Keep one deployable TypeScript application until measured traffic justifies splitting workers. Separate domain logic from Telegram transport and persistence from game rules.

```text
src/
  bot/                 Telegram handlers, keyboards, middleware
  config/              validated environment
  game/
    domain/            framework-independent domain types
    engine/            deterministic state transitions
  infra/
    db/                PostgreSQL access and migrations
  index.ts             composition root
scripts/
  migrate.ts
tests/
```

## Boundaries

- **Telegram adapter:** commands, callback queries, private/group message delivery.
- **Group registration:** verifies group-admin request, stores pending request, owner/admin approval.
- **Game engine:** pure rules and state transitions; no grammY or SQL imports.
- **Persistence:** PostgreSQL is the source of truth.
- **Future workers:** phase timers, action resolution, and notification delivery can move to separate workers later.

## Reliability requirements for the game milestone

1. Every incoming update and player action must be idempotent.
2. Votes and abilities must be validated against match, player, phase, and deadline inside a database transaction.
3. Use a transactional outbox for notifications so a committed game event is not lost if Telegram delivery fails.
4. Persist phase deadlines and recover active matches after process restarts.
5. Keep secret role/action data out of group messages and callback payloads.
6. Version role balance and action-resolution rules for reproducible match outcomes.

## Initial deployment

The foundation uses grammY long polling for the first local/beta run. Before public scale, add webhook deployment, queue-backed delivery, rate-limit handling, metrics, backups, and recovery drills. Redis is not a required dependency in the first milestone.