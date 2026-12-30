CREATE TABLE edge_sheets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  catalog_id TEXT,
  title TEXT NOT NULL,
  source_url TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(user_id,catalog_id)
);
CREATE INDEX edge_sheets_user ON edge_sheets(user_id);
CREATE TABLE edge_sheet_problems (
  sheet_id TEXT NOT NULL REFERENCES edge_sheets(id) ON DELETE CASCADE,
  problem_key TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK(difficulty IN ('easy','medium','hard','unclassified')),
  position INTEGER NOT NULL,
  PRIMARY KEY(sheet_id,problem_key),
  UNIQUE(sheet_id,position)
);
CREATE INDEX edge_sheet_topic ON edge_sheet_problems(sheet_id,topic,position);
-- Unique self-reported solve across sheets; later platform sync can verify it.
CREATE TABLE edge_problem_solves (
  user_id TEXT NOT NULL,
  problem_key TEXT NOT NULL,
  platform TEXT NOT NULL,
  url TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
  solved_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,problem_key)
);
