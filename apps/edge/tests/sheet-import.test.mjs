import test from "node:test";
import assert from "node:assert/strict";
import {manifestUrl,parseManifest,loadManifest} from "../src/sheet-import.mjs";
import {dispatchSheet,problemIdentity} from "../src/sheets.mjs";
import {createTestDb} from "./sqlite-d1.mjs";
const user="123456789012345678",other="223456789012345678";
const source="https://github.com/example-owner/example-repo/blob/main/problems.csv";
const raw="https://raw.githubusercontent.com/example-owner/example-repo/main/problems.csv";
const csv='url,topic,difficulty\r\nhttps://leetcode.com/problems/two-sum/,"Arrays, hashing",Easy\r\nhttps://leetcode.com/problems/two-sum/description/,Other,hard\r\nhttps://codeforces.com/contest/4/problem/A,Math,easy\r\nhttps://example.com/unsupported,Other,medium\r\n';
test("authorized file URLs are normalized to a fixed GitHub host",()=>{
  assert.deepEqual(manifestUrl(source),{url:raw,format:"csv"});
  assert.deepEqual(manifestUrl(raw),{url:raw,format:"csv"});
  for(const url of ["https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet","https://localhost/owner/repo/main/list.csv","https://raw.githubusercontent.com.evil.test/a/b/c/d.csv","https://user:secret@raw.githubusercontent.com/a/b/c/d.csv","https://raw.githubusercontent.com/a/b/main/list.csv?token=abc","http://raw.githubusercontent.com/a/b/main/list.csv","https://github.com/a/b/tree/main/list.csv","https://raw.githubusercontent.com/a/b/main/file.html"]){
    assert.throws(()=>manifestUrl(url));
  }
});
test("CSV, JSON, text and Markdown extract canonical problem links without copying prose",()=>{
  const result=parseManifest(csv,"csv",problemIdentity);
  assert.equal(result.records.length,2);assert.equal(result.skipped,1);assert.equal(result.duplicates,1);
  assert.equal(result.records[0].topic,"Arrays, hashing");assert.equal(result.records[0].difficulty,"easy");
  const json=parseManifest(JSON.stringify({problems:[{url:"https://leetcode.com/problems/two-sum/",topic:"Arrays",difficulty:"medium",title:"Ignored",solution:"Ignored"},"https://cses.fi/problemset/task/1068"]}),"json",problemIdentity);
  assert.equal(json.records.length,2);assert.equal(json.records[0].title,"Two Sum");assert.equal(json.records[0].solution,undefined);
  const md=parseManifest("# Heading\n[Problem](https://leetcode.com/problems/two-sum/)\nhttps://cses.fi/problemset/task/1068.","md",problemIdentity);
  assert.equal(md.records.length,2);assert.equal(md.records[0].topic,"Uncategorized");
  assert.throws(()=>parseManifest("wrong,header\nfoo,bar","csv",problemIdentity));
  assert.throws(()=>parseManifest(JSON.stringify(Array.from({length:501},(_,i)=>"https://cses.fi/problemset/task/"+(1000+i))),"json",problemIdentity),/Too many/);
});
test("fetch is bounded, anonymous, rejects redirects and non-file responses",async()=>{
  const loaded=await loadManifest(source,async(url,init)=>{
    assert.equal(url,raw);assert.equal(init.redirect,"manual");assert.equal(init.method,"GET");assert.equal(init.headers.Authorization,undefined);
    return new Response(csv,{headers:{"Content-Type":"text/plain"}});
  },problemIdentity);
  assert.equal(loaded.records.length,2);
  await assert.rejects(loadManifest(source,async()=>new Response("<html>login</html>",{headers:{"Content-Type":"text/html"}}),problemIdentity));
  await assert.rejects(loadManifest(source,async()=>new Response(null,{status:302,headers:{Location:"http://127.0.0.1"}}),problemIdentity));
  await assert.rejects(loadManifest(source,async()=>new Response("x".repeat(256*1024+1)),problemIdentity));
});
test("new file import is atomic, permission-gated, isolated and replay safe",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  let calls=0,seq=100000000000000000n;
  const run=(options,owner=user,id=String(++seq))=>dispatchSheet({id,data:{options:Object.entries(options).map(([name,value])=>({name,value}))}},{DB:binding},owner,1234,async()=>{calls++;return new Response(csv);});
  const text=x=>JSON.stringify(x.components);
  const options={action:"import-url",source,title:"My DSA sheet",permission:true};
  assert.match(text(await run({...options,permission:false})),/permission required/);
  assert.match(text(await run({...options,source:"https://takeuforward.org/"})),/Unsupported file URL/);
  assert.equal(calls,0);
  const id=String(++seq);
  assert.match(text(await run(options,user,id)),/\*\*2\*\* new problems/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_sheets").get().n,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_sheet_problems").get().n,2);
  assert.match(text(await run(options,user,id)),/\*\*0\*\* new problems/);
  assert.match(text(await run({...options,id},other)),/not in your workspace/);
  assert.equal(calls,2);
  assert.match(text(await run({action:"view",id})),/0\/2/);
  // Imported file cannot exceed the sheet's existing capacity.
  const insert=db.prepare("INSERT INTO edge_sheet_problems(sheet_id,problem_key,url,title,topic,difficulty,position) VALUES(?,?,?,?,?,?,?)");
  for(let i=3;i<=500;i++)insert.run(id,"cses:"+i,"https://cses.fi/problemset/task/"+i,"Problem "+i,"Math","easy",i);
  const result=await dispatchSheet({id:String(++seq),data:{options:Object.entries({...options,id,source:source.replace(".csv",".json")}).map(([name,value])=>({name,value}))}},{DB:binding},user,1234,async()=>Response.json(["https://leetcode.com/problems/valid-parentheses/"]));
  assert.match(text(result),/\*\*0\*\* new problems/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_sheet_problems").get().n,500);
});

test("GitHub raw download failure falls back to the official public contents API",async()=>{
  const calls=[];
  const result=await loadManifest(source,async(url,init)=>{
    calls.push(url);
    assert.equal(init.redirect,"manual");
    assert.equal(init.headers.Authorization,undefined);
    if(calls.length===1)return new Response("not found",{status:404});
    assert.equal(url,"https://api.github.com/repos/example-owner/example-repo/contents/problems.csv?ref=main");
    assert.equal(init.headers.Accept,"application/vnd.github.raw+json");
    return new Response(csv);
  },problemIdentity);
  assert.equal(result.records.length,2);
  assert.equal(calls.length,2);
  await assert.rejects(loadManifest(source,async(url)=>new Response("private details",{status:url.includes("api.github.com")?403:404}),problemIdentity),/Raw download: GitHub returned HTTP 404\. GitHub API fallback: GitHub returned HTTP 403\./);
});
test("link-only TUF and GFG support includes quoted comma slugs and canonical duplicate detection",()=>{
  const input='url,topic,difficulty\nhttps://takeuforward.org/practice/dsa/pattern-1?category=patterns&source=example,Arrays,\n"https://takeuforward.org/practice/dsa/example,-traversal",Trees,\nhttps://www.geeksforgeeks.org/problems/sample-task/1,Math,easy\nhttps://geeksforgeeks.org/problems/sample-task?x=1,Math,hard\n';
  const result=parseManifest(input,"csv",problemIdentity);
  assert.equal(result.records.length,3);
  assert.equal(result.duplicates,1);
  assert.equal(result.skipped,0);
  assert.equal(result.records[0].platform,"takeuforward");
  assert.equal(result.records[0].url,"https://takeuforward.org/practice/dsa/pattern-1?category=patterns&source=example");
  assert.equal(result.records[2].platform,"geeksforgeeks");
  assert.equal(result.records[2].url,"https://www.geeksforgeeks.org/problems/sample-task/1");
  assert.throws(()=>problemIdentity("https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet"));
  assert.throws(()=>problemIdentity("https://geeksforgeeks.org.evil.test/problems/sample-task/1"));
});

test("old Worker runtime accepts manual mode; redirect responses never reach their destination",async()=>{
  const originCalls=[];
  const result=await loadManifest(source,async(url,init)=>{
    if(init.redirect!=="manual")throw new TypeError("Invalid redirect value");
    originCalls.push(url);
    return new Response(csv);
  },problemIdentity);
  assert.equal(result.records.length,2);
  assert.deepEqual(originCalls,[raw]);
  const calls=[];
  await assert.rejects(loadManifest(source,async(url,init)=>{
    assert.equal(init.redirect,"manual");calls.push(url);
    return new Response(null,{status:302,headers:{Location:"http://127.0.0.1/internal"}});
  },problemIdentity),/redirect HTTP 302; redirects are blocked/);
  assert.deepEqual(calls,[raw,"https://api.github.com/repos/example-owner/example-repo/contents/problems.csv?ref=main"]);
});
