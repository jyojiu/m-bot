import { test } from "node:test";
import assert from "node:assert/strict";
import { localTime } from "../src/utils/reminder-time.utils.ts";
test("reminder hour and date follow local timezone", () => {
  assert.deepEqual(localTime(new Date("2026-12-29T20:00:00Z"), "Asia/Kolkata"), {day:"2026-12-30",hour:1});
  assert.deepEqual(localTime(new Date("2026-12-29T00:00:00Z"), "UTC"), {day:"2026-12-29",hour:0});
});
test("invalid timezone is rejected", () => assert.throws(() => localTime(new Date(), "Nowhere/Invalid")));
