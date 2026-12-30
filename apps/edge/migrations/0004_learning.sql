-- Current plans and exercises are independently scoped to the signed Discord user.
CREATE TABLE edge_roadmaps (
  user_id TEXT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  goal TEXT NOT NULL,
  weeks INTEGER NOT NULL CHECK(weeks BETWEEN 1 AND 8),
  daily_minutes INTEGER NOT NULL CHECK(daily_minutes BETWEEN 10 AND 240),
  milestones_json TEXT NOT NULL,
  completed_mask INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE edge_exercises (
  user_id TEXT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK(difficulty IN ('easy','medium','hard')),
  content_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
-- Review metadata only: submitted source code and AI feedback are not stored.
CREATE TABLE edge_practice_reviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK(difficulty IN ('easy','medium','hard')),
  score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100),
  created_at INTEGER NOT NULL
);
CREATE INDEX edge_practice_reviews_user_topic ON edge_practice_reviews(user_id,topic,created_at DESC,id DESC);
