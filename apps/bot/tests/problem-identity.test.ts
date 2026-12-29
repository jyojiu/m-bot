import { test } from "node:test";
import assert from "node:assert/strict";
import { problemIdentity, acceptedCodeforces, solvePoints } from "../src/utils/problem-identity.utils.ts";
test("canonical problem identity deduplicates variants",()=>{
  assert.equal(problemIdentity("https://leetcode.com/problems/two-sum/description/?utm_source=x").problemKey,"leetcode:two-sum");
  assert.equal(problemIdentity("https://codeforces.com/contest/4/problem/a").problemKey,problemIdentity("https://www.codeforces.com/problemset/problem/4/A").problemKey);
  assert.throws(()=>problemIdentity("https://leetcode.com/u/test/"));
});
test("Codeforces imports only accepted valid problems, once",()=>{
  const submission={verdict:"OK",creationTimeSeconds:1700000000,problem:{contestId:4,index:"A"}};
  assert.equal(acceptedCodeforces({status:"OK",result:[submission,submission,{...submission,verdict:"WRONG_ANSWER"}]}).length,1);
  assert.throws(()=>acceptedCodeforces({status:"FAILED"}));
});
test("personal points do not double count reported and confirmed",()=>assert.equal(solvePoints(1,2),20));
