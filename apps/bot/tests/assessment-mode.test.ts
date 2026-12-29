import { test } from "node:test";
import assert from "node:assert/strict";
import { isDescriptivePosition,suggestedDifficulty } from "../../../packages/database/src/repositories/assessment/assessment-mode.ts";
test("mixed questions alternate and pure formats do not",()=>{
  assert.deepEqual([1,2,3,4,5].map(n=>isDescriptivePosition("MIXED",n)),[false,true,false,true,false]);
  assert.equal(isDescriptivePosition("DESCRIPTIVE",1),true);
  assert.equal(isDescriptivePosition("MCQ",2),false);
});
test("adaptive difficulty requires evidence",()=>{
  assert.equal(suggestedDifficulty([10,10]),"EASY");
  assert.equal(suggestedDifficulty([8,9,9]),"HARD");
  assert.equal(suggestedDifficulty([6,7,8]),"MEDIUM");
});
