-- D1 foundation for the developer profile. NULL means a required onboarding
-- answer has not yet been supplied. Profile data is scoped by Discord user ID.
CREATE TABLE developer_profiles (
  user_id TEXT PRIMARY KEY,
  experience_level TEXT CHECK (experience_level IN ('BEGINNER','INTERMEDIATE','ADVANCED','EXPERT')),
  years_of_experience REAL CHECK (years_of_experience BETWEEN 0 AND 80),
  languages TEXT,
  interests TEXT,
  goals TEXT,
  daily_minutes INTEGER CHECK (daily_minutes BETWEEN 5 AND 480),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_interaction TEXT NOT NULL
);
CREATE TABLE developer_skills (
  user_id TEXT NOT NULL REFERENCES developer_profiles(user_id) ON DELETE CASCADE,
  skill_key TEXT NOT NULL,
  name TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('BEGINNER','INTERMEDIATE','ADVANCED','EXPERT')),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  last_interaction TEXT NOT NULL,
  PRIMARY KEY (user_id, skill_key)
);
CREATE INDEX developer_skills_active ON developer_skills(user_id, active);
