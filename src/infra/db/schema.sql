CREATE TABLE IF NOT EXISTS registered_groups (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chat_id BIGINT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  username TEXT,
  invite_link TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'suspended', 'inactive')),
  requested_by BIGINT NOT NULL,
  requested_by_name TEXT,
  reviewed_by BIGINT,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS registered_groups_status_created_idx
  ON registered_groups (status, created_at DESC);

CREATE TABLE IF NOT EXISTS group_registration_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_id BIGINT REFERENCES registered_groups(id) ON DELETE SET NULL,
  chat_id BIGINT NOT NULL,
  actor_telegram_id BIGINT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('requested', 'approved', 'rejected', 'suspended', 'reactivated', 'unregistered')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS group_registration_audit_chat_idx
  ON group_registration_audit (chat_id, created_at DESC);

CREATE TABLE IF NOT EXISTS player_profiles (
  telegram_id BIGINT PRIMARY KEY,
  username TEXT,
  display_name TEXT NOT NULL,
  xp BIGINT NOT NULL DEFAULT 0 CHECK (xp >= 0),
  reputation INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_matches (
  id UUID PRIMARY KEY,
  group_id BIGINT NOT NULL REFERENCES registered_groups(id),
  status TEXT NOT NULL CHECK (status IN ('lobby', 'active', 'finished', 'cancelled')),
  player_count INTEGER NOT NULL DEFAULT 0 CHECK (player_count BETWEEN 0 AND 45),
  phase TEXT,
  phase_deadline TIMESTAMPTZ,
  rules_version TEXT NOT NULL DEFAULT '0.1.0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS one_live_match_per_group_idx
  ON game_matches (group_id) WHERE status IN ('lobby', 'active');



-- Durable gameplay snapshots and private interaction sessions.
ALTER TABLE game_matches
  ADD COLUMN IF NOT EXISTS state_json JSONB,
  ADD COLUMN IF NOT EXISTS vote_session_json JSONB,
  ADD COLUMN IF NOT EXISTS night_queue_json JSONB;

CREATE TABLE IF NOT EXISTS game_players (
  match_id UUID NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  telegram_id BIGINT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('alive', 'dead', 'observer', 'left')),
  role_key TEXT,
  faction_key TEXT,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (match_id, telegram_id)
);

CREATE TABLE IF NOT EXISTS game_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, event_key)
);

CREATE TABLE IF NOT EXISTS notification_outbox (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  chat_id BIGINT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notification_outbox_pending_idx
  ON notification_outbox (status, available_at)
  WHERE status IN ('pending', 'failed');