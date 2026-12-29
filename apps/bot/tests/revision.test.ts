import { test } from "node:test";
import assert from "node:assert/strict";
import { nextRevision } from "../src/utils/revision-schedule.utils.ts";
const now = new Date("2026-12-29T00:00:00Z");
test("good recall advances stage and schedules increasing intervals", () => {
  assert.deepEqual(nextRevision(0, "good", now), {stage: 1, dueAt: new Date("2026-12-30T00:00:00Z")});
  assert.equal(nextRevision(5, "good", now).stage, 5);
  assert.equal(nextRevision(5, "good", now).dueAt.getTime() - now.getTime(), 60 * 86400000);
});
test("again resets learning, hard lowers stage, invalid stage is rejected", () => {
  assert.deepEqual(nextRevision(3, "again", now), {stage: 0, dueAt: new Date("2026-12-29T00:10:00Z")});
  assert.equal(nextRevision(3, "hard", now).stage, 2);
  assert.throws(() => nextRevision(99, "good", now));
});
