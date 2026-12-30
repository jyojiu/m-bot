-- A platform-verified solve records when it was first accepted into TARS.
-- Existing verified solves remain valid for all-time boards, never retroactive contests.
ALTER TABLE edge_problem_solves ADD COLUMN verified_recorded_at INTEGER;
CREATE INDEX edge_solves_competition ON edge_problem_solves(user_id,verified_solved_at,verified_recorded_at);

CREATE TABLE edge_community_members (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  alias TEXT NOT NULL,
  alias_key TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  global_visible INTEGER NOT NULL DEFAULT 0 CHECK(global_visible IN (0,1)),
  enrolled_at INTEGER NOT NULL,
  PRIMARY KEY(guild_id,user_id),
  UNIQUE(guild_id,alias_key)
);
CREATE INDEX edge_community_visibility ON edge_community_members(active,global_visible);
CREATE TABLE edge_community_challenges (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('daily','weekly')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  settle_at INTEGER NOT NULL,
  goal INTEGER NOT NULL,
  finalized_at INTEGER,
  UNIQUE(guild_id,kind,starts_at)
);
CREATE INDEX edge_community_settle ON edge_community_challenges(guild_id,finalized_at,settle_at);
CREATE TABLE edge_community_entries (
  challenge_id TEXT NOT NULL REFERENCES edge_community_challenges(id),
  user_id TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  withdrawn_at INTEGER,
  PRIMARY KEY(challenge_id,user_id)
);
CREATE TABLE edge_community_results (
  challenge_id TEXT NOT NULL REFERENCES edge_community_challenges(id),
  user_id TEXT NOT NULL,
  points INTEGER NOT NULL,
  solves INTEGER NOT NULL,
  place INTEGER,
  trophy INTEGER NOT NULL DEFAULT 0 CHECK(trophy IN (0,1)),
  PRIMARY KEY(challenge_id,user_id)
);
CREATE INDEX edge_community_results_user ON edge_community_results(user_id);
