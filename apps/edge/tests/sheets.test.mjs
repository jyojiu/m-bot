import test from "node:test";
import assert from "node:assert/strict";
import {createTestDb} from "./sqlite-d1.mjs";
import {dispatchSheet,problemIdentity,allSheetStats} from "../src/sheets.mjs";
import {seedCatalog,catalog} from "../src/sheet-catalog.mjs";
const user="123456789012345678",other="223456789012345678";
test("canonical platform identities exclude untrusted hosts and collapse alternate URLs",()=>{
  assert.deepEqual(problemIdentity("https://leetcode.com/problems/two-sum/description/?x=1"),problemIdentity("https://www.leetcode.com/problems/two-sum"));
  assert.deepEqual(problemIdentity("https://codeforces.com/contest/4/problem/a"),problemIdentity("https://codeforces.com/problemset/problem/4/A"));
  for(const url of ["http://leetcode.com/problems/two-sum","https://leetcode.com.evil.com/problems/two-sum","https://other@leetcode.com/problems/two-sum","https://cses.fi/problemset","https://localhost/"]){
    assert.throws(()=>problemIdentity(url));
  }
  assert.equal(catalog.length,12);
  assert.equal(seedCatalog("handbook75").length,75);
  assert.equal(seedCatalog("atcoder-dp").length,26);
});
test("sheet ownership, source links, pagination, replay safety and atomic import",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  let seq=100000000000000000n;
  const cmd=async(options,owner=user,id=String(++seq))=>dispatchSheet({id,data:{options:Object.entries(options).map(([name,value])=>({name,value}))}},{DB:binding},owner,1234);
  const text=body=>JSON.stringify(body.components);
  const count=id=>db.prepare("SELECT COUNT(*) AS n FROM edge_sheet_problems WHERE sheet_id=?").get(id).n;
  await cmd({action:"follow",catalog:"handbook75"});
  const handbook=db.prepare("SELECT id FROM edge_sheets WHERE catalog_id='handbook75'").get().id;
  assert.equal(count(handbook),75);
  await cmd({action:"follow",catalog:"handbook75"});
  assert.equal(count(handbook),75);
  assert.match(text(await cmd({action:"view",id:handbook,page:15})),/Page 15\/15/);
  await cmd({action:"follow",catalog:"striver-a2z"});
  const source=db.prepare("SELECT id FROM edge_sheets WHERE catalog_id='striver-a2z'").get().id;
  assert.equal(count(source),0);
  assert.match(text(await cmd({action:"import",id:source,links:"https://leetcode.com/problems/two-sum/ https://evil.com"})),/Unsupported URL/);
  assert.equal(count(source),0);
  const options={action:"import",id:source,links:"https://leetcode.com/problems/two-sum/ https://leetcode.com/problems/two-sum/description/ https://codeforces.com/contest/4/problem/A"};
  await cmd(options);
  await cmd(options);
  assert.equal(count(source),2);
  assert.deepEqual(db.prepare("SELECT position FROM edge_sheet_problems WHERE sheet_id=? ORDER BY position").all(source).map(x=>x.position),[1,2]);
  assert.match(text(await cmd({action:"solve",id:source,position:1},other)),/not in your workspace/);
  await cmd({action:"solve",id:source,position:1});
  await cmd({action:"solve",id:source,position:1});
  assert.equal((await allSheetStats(binding,user)).solved,1);
  assert.equal((await allSheetStats(binding,other)).solved,0);
  assert.equal(db.prepare("SELECT verified FROM edge_problem_solves").get().verified,0);
});
