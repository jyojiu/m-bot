import { test } from "node:test";
import assert from "node:assert/strict";
import { badgesFor } from "../src/utils/badges.utils.ts";
test("badges unlock on threshold and do not confuse reported with confirmed",()=>{
  const b=badgesFor({assessments:1,milestones:4,exercises:5,streak:7,reported:100,confirmed:0});
  assert.equal(b.find(x=>x.name==="Century")?.obtained,true);
  assert.equal(b.find(x=>x.name==="Public Profile Solver")?.obtained,false);
  assert.equal(b.find(x=>x.name==="Road Builder")?.obtained,false);
});
