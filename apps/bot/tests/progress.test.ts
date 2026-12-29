import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateStreak, calculateXP } from "../src/utils/progress.utils.ts";

test("streak counts calendar days in the configured timezone and not duplicate events", () => {
  const now = new Date("2026-12-29T20:00:00Z");
  const dates = ["2026-12-28T19:00:00Z", "2026-12-28T22:00:00Z", "2026-12-29T19:00:00Z"].map(x => new Date(x));
  assert.deepEqual(calculateStreak(dates, "Asia/Kolkata", now), {streak: 2, todayActive: true});
});
test("yesterday's streak remains active until today's end, but gaps stop the count", () => {
  const now = new Date("2026-12-29T12:00:00Z");
  const dates = ["2026-12-28T12:00:00Z", "2026-12-27T12:00:00Z", "2026-12-25T12:00:00Z"].map(x => new Date(x));
  assert.deepEqual(calculateStreak(dates, "UTC", now), {streak: 2, todayActive: false});
});
test("XP derives from completed counts and advances level at 100 points", () => {
  assert.deepEqual(calculateXP(3, 2, 2), { xp: 100, level: 2, nextLevelIn: 100 });
});
