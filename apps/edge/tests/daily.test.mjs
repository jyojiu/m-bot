import test from "node:test";
import assert from "node:assert/strict";
import {createTestDb} from "./sqlite-d1.mjs";
import {manageDaily,dailyTick,localClock} from "../src/daily.mjs";
import {reviewSchedule} from "../src/revision.mjs";
const user="123456789012345678";
const cmd=(n,options)=>({id:String(123456789012345700n+BigInt(n)),data:{options:Object.entries(options).map(([name,value])=>({name,value}))}});
test("daily opt-in, timezone, concurrent cron delivery, replay-safe disable and next-day behavior",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env={DB:binding},messages=[];
  const send=async(id,body)=>{assert.equal(id,user);messages.push(body);};
  // 13:30 UTC = 19:00 India Standard Time.
  const now=Date.UTC(2026,11,30,13,30);
  assert.deepEqual(localClock(now,"Asia/Kolkata"),{day:"2026-12-30",minute:19*60});
  await dailyTick(binding,user,send,now);assert.equal(messages.length,0);
  assert.match(await manageDaily(cmd(1,{action:"set",hour:19,minute:0,timezone:"Asia/Kolkata",mode:"both"}),env,user),/enabled/);
  await dailyTick(binding,user,send,now-60000);assert.equal(messages.length,0);
  db.prepare("INSERT INTO edge_revision_cards(id,user_id,topic,question,answer,due_at,created_at) VALUES(?,?,?,?,?,?,?)").run("card",user,"Java","Q","A",now,now);
  await Promise.all([dailyTick(binding,user,send,now),dailyTick(binding,user,send,now)]);
  assert.equal(messages.length,1);assert.match(messages[0],/1 card/);assert.match(messages[0],/Learning:/);
  await dailyTick(binding,user,send,now+60000);assert.equal(messages.length,1);
  assert.match(await manageDaily(cmd(2,{action:"disable"}),env,user),/disabled/);
  assert.match(await manageDaily(cmd(1,{action:"set",hour:19,timezone:"Asia/Kolkata"}),env,user),/processed/);
  await dailyTick(binding,user,send,now+86400000);assert.equal(messages.length,1);
  await manageDaily(cmd(3,{action:"set",hour:19,mode:"revision"}),env,user);
  await dailyTick(binding,user,send,now+86400000);assert.equal(messages.length,2);
  assert.doesNotMatch(messages[1],/Learning:/);
});
test("revision-only skips empty queue and failed DMs never retry same day",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env={DB:binding};let attempts=0;
  const now=Date.UTC(2026,11,30,12);
  await manageDaily(cmd(1,{action:"set",hour:12,timezone:"UTC",mode:"revision"}),env,user);
  const send=async()=>{attempts++;throw new Error("DMs disabled");};
  await dailyTick(binding,user,send,now);assert.equal(attempts,0);
  db.prepare("INSERT INTO edge_revision_cards(id,user_id,topic,question,answer,due_at,created_at) VALUES(?,?,?,?,?,?,?)").run("card",user,"Java","Q","A",now,now);
  await dailyTick(binding,user,send,now);
  await dailyTick(binding,user,send,now+60000);
  assert.equal(attempts,1);
  assert.equal(db.prepare("SELECT status FROM edge_daily_deliveries").get().status,"failed");
  await dailyTick(binding,user,send,now+86400000+3600000);assert.equal(attempts,1);
});
test("spaced repetition intervals remain bounded",()=>{
  assert.deepEqual(reviewSchedule(4,"again",0),{stage:0,due:600000});
  assert.deepEqual(reviewSchedule(0,"good",0),{stage:1,due:86400000});
  assert.deepEqual(reviewSchedule(1,"good",0),{stage:2,due:3*86400000});
  assert.deepEqual(reviewSchedule(5,"easy",0),{stage:5,due:30*86400000});
});
