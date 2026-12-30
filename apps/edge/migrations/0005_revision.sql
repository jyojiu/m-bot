CREATE TABLE edge_revision_cards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  topic TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 5),
  due_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  last_review_id TEXT,
  last_rating TEXT CHECK(last_rating IN ('again','hard','good','easy')),
  last_reviewed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX edge_revision_due ON edge_revision_cards(user_id,active,due_at);
CREATE TABLE edge_revision_reviews (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  topic TEXT NOT NULL,
  rating TEXT NOT NULL CHECK(rating IN ('again','hard','good','easy')),
  stage INTEGER NOT NULL,
  reviewed_at INTEGER NOT NULL
);
CREATE INDEX edge_revision_reviews_user_time ON edge_revision_reviews(user_id,reviewed_at);
-- Record the review inside the same atomic SQL operation as the schedule update.
CREATE TRIGGER edge_revision_record_review AFTER UPDATE OF last_review_id ON edge_revision_cards
WHEN NEW.last_review_id IS NOT NULL AND NEW.last_review_id IS NOT OLD.last_review_id
BEGIN
  INSERT INTO edge_revision_reviews(id,card_id,user_id,topic,rating,stage,reviewed_at)
  VALUES(NEW.last_review_id,NEW.id,NEW.user_id,NEW.topic,NEW.last_rating,NEW.stage,NEW.last_reviewed_at);
END;

CREATE TABLE edge_daily_preferences (
  user_id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  hour INTEGER NOT NULL DEFAULT 19 CHECK(hour BETWEEN 0 AND 23),
  minute INTEGER NOT NULL DEFAULT 0 CHECK(minute BETWEEN 0 AND 59),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  mode TEXT NOT NULL DEFAULT 'both' CHECK(mode IN ('learning','revision','both')),
  last_interaction TEXT NOT NULL
);
CREATE TABLE edge_daily_deliveries (
  user_id TEXT NOT NULL,
  local_day TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('claimed','sent','failed')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,local_day)
);
