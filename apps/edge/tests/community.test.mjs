import test from "node:test";
import assert from "node:assert/strict";
import {createTestDb} from "./sqlite-d1.mjs";
import {challengeWindow,dispatchCommunity,finalizeDue} from "../src/community.mjs";
const DAY=86400000,now=Date.UTC(2026,11,30,12);
const guild="123456789012345678",otherGuild="123456789012345679",a="123456789012345680",b="123456789012345681",c="123456789012345682";
const str=body=>JSON.stringify(body.components);
function setup(t){
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const cmd=(user,opts,time=now,server=guild)=>dispatchCommunity({guild_id:server,data:{options:Object.entries(opts).map(([name,value])=>({name,value}))}},{DB:binding},user,time);
  const account=user=>db.prepare("INSERT INTO edge_platform_accounts(user_id,platform,handle,handle_key,active,verified_at) VALUES(?,'codeforces',?,?,1,?)").run(user,user,user,now-DAY);
  const solve=(user,key,accepted,recorded,xp=10,verified=1)=>db.prepare("INSERT INTO edge_problem_solves(user_id,problem_key,platform,url,solved_at,verified,verified_xp,verified_solved_at,verified_recorded_at) VALUES(?,?,'codeforces','https://codeforces.com/problemset/problem/4/A',?,?,?,?,?)").run(user,key,accepted,verified,verified?xp:0,verified?accepted:null,verified?recorded:null);
  return {db,binding,cmd,account,solve};
}
test("UTC daily and Monday weekly windows do not overlap within each kind",()=>{
  const d=challengeWindow(guild,"daily",now),w=challengeWindow(guild,"weekly",now);
  assert.equal(d.starts_at,Date.UTC(2026,11,30));assert.equal(d.ends_at,d.starts_at+DAY);
  assert.equal(w.starts_at,Date.UTC(2026,11,28));assert.equal(w.ends_at,w.starts_at+7*DAY);
  assert.equal(d.settle_at,d.ends_at+DAY);
});
test("opt-in server and global boards, aliases and guild isolation",async t=>{
  const {db,cmd,solve}=setup(t);
  assert.match(str(await cmd(a,{action:"leaderboard"})),/Join the community/);
  assert.match(str(await cmd(a,{action:"enroll",alias:"Alpha",global:true})),/Community profile ready/);
  assert.match(str(await cmd(b,{action:"enroll",alias:"alpha"})),/Alias unavailable/);
  await cmd(b,{action:"enroll",alias:"Beta"});
  await cmd(c,{action:"enroll",alias:"Gamma",global:true},now,otherGuild);
  solve(a,"cf:a",now,now,25);solve(b,"cf:b",now,now,50);solve(c,"cf:c",now,now,10);
  solve(a,"manual",now,now,0,0);
  const server=str(await cmd(a,{action:"leaderboard",scope:"server"}));
  assert.match(server,/#2|🥈/);assert.match(server,/Beta/);assert.doesNotMatch(server,/Gamma/);
  const global=str(await cmd(a,{action:"leaderboard",scope:"global"}));assert.match(global,/Gamma/);assert.doesNotMatch(global,/Beta/);
  assert.match(str(await cmd(b,{action:"leaderboard",scope:"global"})),/Enable global visibility/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_community_members WHERE active=1").get().n,3);
  await cmd(b,{action:"leave"});
  assert.doesNotMatch(str(await cmd(a,{action:"leaderboard"})),/Beta/);
  assert.match(str(await cmd(a,{action:"enroll",alias:"Gamma",global:true})),/Community profile ready/); // alias scope is the guild
});
test("daily entries require verified account; scores use join, submission and record cutoffs; settlement is replay safe",async t=>{
  const {db,binding,cmd,account,solve}=setup(t);
  await cmd(a,{action:"enroll",alias:"Alpha"});
  await cmd(b,{action:"enroll",alias:"Beta"});
  const d=challengeWindow(guild,"daily",now);
  assert.match(str(await cmd(a,{action:"join",kind:"daily"})),/Verify your Codeforces/);
  account(a);account(b);
  await cmd(a,{action:"join",kind:"daily"});await cmd(b,{action:"join",kind:"daily"});
  await cmd(a,{action:"join",kind:"daily"},now+1000);
  assert.equal(db.prepare("SELECT joined_at FROM edge_community_entries WHERE challenge_id=? AND user_id=?").get(d.id,a).joined_at,now);
  solve(a,"old",now-1,now+1000,50); // accepted before join
  solve(a,"manual",now+1,now+1,0,0); // unverified
  solve(a,"today",now+1,now+2,25);
  solve(a,"grace",d.ends_at-1,d.settle_at-1,25);
  solve(a,"too-late",now+10,d.settle_at,50);
  solve(a,"outside",d.ends_at,d.ends_at+1,50);
  solve(a,"historical",now+5,null,50);
  solve(b,"today",now+1,now+2,25);solve(b,"second",now+2,now+3,25);
  const live=str(await cmd(a,{action:"standings",challenge:d.id},d.ends_at+10));
  assert.match(live,/Sync grace/);assert.match(live,/50 XP/);
  await finalizeDue(binding,guild,d.settle_at);
  let results=db.prepare("SELECT user_id,points,solves,place,trophy FROM edge_community_results ORDER BY user_id").all();
  assert.deepEqual(results.map(r=>({...r})),[{user_id:a,points:50,solves:2,place:1,trophy:1},{user_id:b,points:50,solves:2,place:1,trophy:1}]);
  // Later sync cannot alter the saved results, even when a retry runs the scheduler.
  solve(b,"post-settle",now+5,d.settle_at+1,50);
  await finalizeDue(binding,guild,d.settle_at+DAY);
  results=db.prepare("SELECT points,trophy FROM edge_community_results ORDER BY user_id").all();
  assert.deepEqual(results.map(r=>({...r})),[{points:50,trophy:1},{points:50,trophy:1}]);
  assert.match(str(await cmd(a,{action:"history"},d.settle_at)),/Trophy/);
  assert.match(str(await cmd(a,{action:"results",challenge:d.id},d.settle_at,otherGuild)),/Join the community/);
  await cmd(b,{action:"leave"},d.settle_at+50);
  const final=str(await cmd(a,{action:"results",challenge:d.id},d.settle_at+100));
  assert.match(final,/Former member/);assert.doesNotMatch(final,/Beta/);
});
test("withdrawal cannot be replayed for a new entry, and solo competition awards no trophy",async t=>{
  const {db,binding,cmd,account,solve}=setup(t);
  for(const [user,alias] of [[a,"Alpha"],[b,"Beta"]]){
    await cmd(user,{action:"enroll",alias});account(user);await cmd(user,{action:"join",kind:"daily"});
  }
  const d=challengeWindow(guild,"daily",now);
  await cmd(b,{action:"withdraw",challenge:d.id},now+2);
  assert.match(str(await cmd(b,{action:"join",kind:"daily"},now+3)),/cannot be rejoined/);
  solve(a,"one",now+4,now+5,10);solve(b,"two",now+4,now+5,50);
  await finalizeDue(binding,guild,d.settle_at);
  const r=db.prepare("SELECT user_id,place,trophy FROM edge_community_results").all();
  assert.deepEqual(r.map(x=>({...x})),[{user_id:a,place:1,trophy:0}]);
  assert.match(str(await cmd(a,{action:"join",challenge:d.id},d.settle_at)),/Challenge closed/);
});
