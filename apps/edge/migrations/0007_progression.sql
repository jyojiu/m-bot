-- Preserve all Phase 5 solve history. A verified reward replaces a manual reward;
-- the canonical (user_id, problem_key) constraint remains the source of deduplication.
ALTER TABLE edge_problem_solves ADD COLUMN verified_xp INTEGER NOT NULL DEFAULT 0 CHECK(verified_xp IN (0,10,25,50));
ALTER TABLE edge_problem_solves ADD COLUMN verified_solved_at INTEGER;
CREATE INDEX edge_solves_user_day ON edge_problem_solves(user_id,solved_at);

CREATE TABLE edge_platform_accounts (
  user_id TEXT NOT NULL,
  platform TEXT NOT NULL CHECK(platform IN ('codeforces','leetcode')),
  handle TEXT NOT NULL,
  handle_key TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
  proof TEXT,
  proof_expires_at INTEGER,
  verified_at INTEGER,
  last_sync_attempt INTEGER,
  last_sync INTEGER,
  PRIMARY KEY(user_id,platform)
);
-- Keep the verified handle reserved even when disconnected, so it cannot
-- generate verified rewards for another TARS account.
CREATE UNIQUE INDEX edge_verified_handle ON edge_platform_accounts(platform,handle_key) WHERE verified_at IS NOT NULL;
CREATE TABLE edge_cf_api_gate (id INTEGER PRIMARY KEY CHECK(id=1), next_at INTEGER NOT NULL);
INSERT INTO edge_cf_api_gate(id,next_at) VALUES(1,0);
