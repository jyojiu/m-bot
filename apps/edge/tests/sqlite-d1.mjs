import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
// Real SQLite SQL in an isolated in-memory DB, wrapped in the subset of D1 used here.
export function createTestDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_experiment.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0002_profiles.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0003_ai.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0004_learning.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0005_revision.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0006_sheets.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0007_progression.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0008_community.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../migrations/0009_leetcode_sync.sql", import.meta.url), "utf8"));
  const binding = {
    async batch(statements) {
      db.exec("BEGIN");
      try {const results=[];for(const statement of statements)results.push(await statement.run());db.exec("COMMIT");return results;}catch(error){db.exec("ROLLBACK");throw error;}
    },
    prepare(sql) {
      const statement = db.prepare(sql);
      const bind = (...args) => ({
        async run() { return { meta: { changes: Number(statement.run(...args).changes) } }; },
        async first() { return statement.get(...args) ?? null; },
        async all() { return { results: statement.all(...args) }; }
      });
      return { bind, ...bind() };
    }
  };
  return { db, binding };
}
