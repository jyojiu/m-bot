import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePracticeExercise } from "../src/utils/practice-validator.utils.ts";

const exercise = { title: "Two sum", prompt: "Find a pair.", examples: "Input: [1,2], target 3; output [0,1]", hints: ["Start with brute force.", "Use a map.", "Track prior values."] };
test("validates original challenge and three hints", () => {
  assert.deepEqual(parsePracticeExercise(JSON.stringify(exercise)), exercise);
});
test("rejects missing or extra hints and oversized or empty content", () => {
  assert.throws(() => parsePracticeExercise(JSON.stringify({ ...exercise, hints: ["a"] })));
  assert.throws(() => parsePracticeExercise(JSON.stringify({ ...exercise, hints: ["a","b","c","d"] })));
  assert.throws(() => parsePracticeExercise(JSON.stringify({ ...exercise, prompt: "x".repeat(2001) })));
  assert.throws(() => parsePracticeExercise(JSON.stringify({ ...exercise, title: " " })));
});
