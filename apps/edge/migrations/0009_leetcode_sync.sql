-- Synced LeetCode progress is personal, never competition-verified.
ALTER TABLE edge_problem_solves ADD COLUMN synced_from TEXT CHECK(synced_from IS NULL OR synced_from='leetcode');
CREATE TABLE edge_lc_api_gate (id INTEGER PRIMARY KEY CHECK(id=1), next_at INTEGER NOT NULL);
INSERT INTO edge_lc_api_gate(id,next_at) VALUES(1,0);
