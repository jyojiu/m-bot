import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRoadmapTasks } from "../src/utils/roadmap-validator.utils.ts";
test("assigns milestone positions locally", () => {
  assert.deepEqual(parseRoadmapTasks('{"tasks":[{"position":99,"title":" Arrays ","description":"Implement a search."}]}', 1),
    [{ position: 1, title: "Arrays", description: "Implement a search." }]);
});
test("rejects invalid lengths, counts and empty descriptions", () => {
  assert.throws(() => parseRoadmapTasks('{"tasks":[]}', 1));
  assert.throws(() => parseRoadmapTasks('{"tasks":[{"title":"A","description":""}]}', 1));
  assert.throws(() => parseRoadmapTasks(JSON.stringify({tasks:[{title:"a".repeat(81),description:"x"}]}),1));
  assert.throws(() => parseRoadmapTasks('{"tasks":[]}', 0));
});
test("accepts a fenced JSON response", () => {
  assert.equal(parseRoadmapTasks('```json\n{"tasks":[{"title":"A","description":"B"}]}\n```', 1)[0]?.title, "A");
});
