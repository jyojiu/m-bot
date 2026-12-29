-- Separate sandbox database; never apply this migration to the production PostgreSQL database.
CREATE TABLE IF NOT EXISTS edge_ai_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS edge_ai_user_day ON edge_ai_requests(user_id, day);

CREATE TABLE IF NOT EXISTS edge_reminders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','sending','sent','failed','cancelled'))
);
CREATE INDEX IF NOT EXISTS edge_due ON edge_reminders(user_id, status, due_at);
-- Keep at most one pending/sending reminder per test user.
CREATE UNIQUE INDEX IF NOT EXISTS edge_one_active ON edge_reminders(user_id) WHERE status IN ('pending','sending');

CREATE TABLE IF NOT EXISTS edge_scheduler (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_tick INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS edge_cancel_requests (
  id TEXT PRIMARY KEY
);
