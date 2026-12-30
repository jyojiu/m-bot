CREATE TABLE edge_ai_configs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('groq','openai','anthropic','gemini')),
  model TEXT NOT NULL,
  sealed_key TEXT NOT NULL,
  validated INTEGER NOT NULL DEFAULT 0 CHECK(validated IN (0,1)),
  UNIQUE(user_id, name)
);
CREATE INDEX edge_ai_configs_user ON edge_ai_configs(user_id);
CREATE TABLE edge_ai_preferences (
  user_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'fallback' CHECK(mode IN ('fallback','selected','off')),
  default_id TEXT REFERENCES edge_ai_configs(id) ON DELETE SET NULL,
  history_enabled INTEGER NOT NULL DEFAULT 0 CHECK(history_enabled IN (0,1)),
  history_json TEXT NOT NULL DEFAULT '[]',
  revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE edge_ai_action_receipts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL
);
