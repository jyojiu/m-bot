import test from "node:test";
import assert from "node:assert/strict";
import { createWorker } from "../src/worker.mjs";
import { createTestDb } from "./sqlite-d1.mjs";
import { commands } from "../src/commands.mjs";

const now = 1798500000000;
const user = "123456789012345678";
const guild = "123456789012345679";
const app = "123456789012345680";
const channel = "123456789012345681";
const idFor = n => String(123456789012345700n + BigInt(n));
const { publicKey, privateKey } = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
const publicHex = Buffer.from(await crypto.subtle.exportKey("raw", publicKey)).toString("hex");
const envFor = DB => ({ DB, DISCORD_PUBLIC_KEY: publicHex, DISCORD_APPLICATION_ID: app, TEST_GUILD_ID: guild, TEST_USER_ID: user, DISCORD_BOT_TOKEN: "fake-test-token", GROQ_API_KEY: "fake-test-key", GROQ_MODEL: "fake-model" });
function interaction(name, options = [], n = 0) {
  return { id: idFor(n), application_id: app, type: 2, guild_id: guild, member: { user: { id: user } }, token: "test-interaction-token", data: { name, options } };
}
async function signed(payload, ts = now, tamper = false) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  const timestamp = String(Math.floor(ts / 1000));
  const signature = Buffer.from(await crypto.subtle.sign("Ed25519", privateKey, new TextEncoder().encode(timestamp + body))).toString("hex");
  return new Request("https://edge.example/interactions", { method: "POST", headers: {
    "X-Signature-Ed25519": signature, "X-Signature-Timestamp": timestamp, "Content-Type": "application/json"
  }, body: tamper ? body + " " : body });
}
// Extract the text Discord actually displays so domain assertions also cover
// native embeds. Dedicated UI tests below inspect the unmodified payload.
const flatten=components=>(components??[]).flatMap(c=>[c,...flatten(c.components),...(c.accessory?[c.accessory]:[])]);
const viewText=body=>flatten(body.components).filter(c=>c.type===10).map(c=>c.content.replace(/\*\*([^\n]+)\*\*\n/g,"$1: ")).join("\n");
function displayed(body){
  if(body.flags&32768)return {...body,content:viewText(body)};
  if(!body.embeds?.length)return body;
  return {...body,content:body.embeds.map(e=>[e.title,e.description,...(e.fields??[]).map(f=>f.name+": "+f.value)].join("\n")).join("\n")};
}
function mockNetwork() {
  const calls = [];
  const network = async (url, init) => {
    calls.push({ url, method: init.method, body: displayed(JSON.parse(init.body)) });
    if (url.includes("api.groq.com")) return Response.json({ choices: [{ message: { content: "Use a hash map." } }] });
    if (url.endsWith("/users/@me/channels")) return Response.json({ id: channel });
    return Response.json({ ok: true });
  };
  return { calls, network };
}
async function invoke(worker, env, request) {
  const tasks = [];
  const response = await worker.fetch(request, env, { waitUntil(promise) { tasks.push(promise); } });
  const body = await response.json();
  await Promise.all(tasks);
  return { status: response.status, body };
}

test("health, signed PING, tampering, stale signature, invalid JSON and oversized payload", async () => {
  const worker = createWorker(() => { throw new Error("No network expected"); }, () => now);
  const env = envFor(null);
  assert.equal((await worker.fetch(new Request("https://edge.example/health"), env, {})).status, 200);
  assert.deepEqual((await invoke(worker, env, await signed({ type: 1 }))).body, { type: 1 });
  assert.equal((await invoke(worker, env, await signed({ type: 1 }, now, true))).status, 401);
  assert.equal((await invoke(worker, env, await signed({ type: 1 }, now - 301000))).status, 401);
  assert.equal((await invoke(worker, env, await signed("{"))).status, 400);
  assert.equal((await invoke(worker, env, await signed("x".repeat(33000)))).status, 413);
  const unsigned = new Request("https://edge.example/interactions", { method: "POST", body: '{"type":1}' });
  assert.equal((await invoke(worker, env, unsigned)).status, 401);
});

test("only the dedicated guild, application and tester may execute commands", async () => {
  const worker = createWorker(() => { throw new Error("No network expected"); }, () => now);
  const env = envFor(null);
  const valid = await invoke(worker, env, await signed(interaction("edge-ping")));
  assert.equal(valid.body.type, 4);
  assert.equal(valid.body.data.flags, 64);
  assert.deepEqual(valid.body.data.allowed_mentions.parse, []);
  assert.match(valid.body.data.embeds[0].description,/Pong/);
  for (const config of [
    { TEST_USER_ID: channel }, { TEST_GUILD_ID: channel }, { DISCORD_APPLICATION_ID: channel }, { TEST_USER_ID: "" }
  ]) {
    const denied = await invoke(worker, { ...env, ...config }, await signed(interaction("edge-ping")));
    assert.match(denied.body.data.content, /restricted/);
  }
  assert.match((await invoke(worker, env, await signed({ ...interaction("edge-ping"), type: 3 }))).body.data.content,/control is no longer available/);
});

test("D1 status, deferred AI reply, duplicate protection and five-request UTC limit", async t => {
  const { db, binding } = createTestDb(); t.after(() => db.close());
  const { calls, network } = mockNetwork();
  const worker = createWorker(network, () => now);
  const env = envFor(binding);
  const status = await invoke(worker, env, await signed(interaction("edge-status")));
  assert.equal(status.body.type, 5);
  assert.match(calls.at(-1).body.content, /not observed/);
  const ask = n => interaction("edge-ask", [{ name: "question", value: "How do I use a map?" }], n);
  for (const n of [1, 1, 2, 3, 4, 5, 6]) {
    const result = await invoke(worker, env, await signed(ask(n)));
    assert.equal(result.body.type, 5);
    assert.equal(result.body.data.flags, 64);
  }
  const aiCalls = calls.filter(call => call.url.includes("api.groq.com"));
  assert.equal(aiCalls.length, 5);
  assert.equal(aiCalls[0].body.messages[1].content, "How do I use a map?");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM edge_ai_requests").get().count, 5);
  assert.match(calls.at(-1).body.content, /limit reached/);
});

test("one-time reminder survives requests, cancellation replay is safe, cron claims exactly once", async t => {
  const { db, binding } = createTestDb(); t.after(() => db.close());
  const { calls, network } = mockNetwork();
  let time = now;
  const worker = createWorker(network, () => time);
  const env = envFor(binding);
  const reminder = (action, n) => interaction("edge-reminder", [{ name: "action", value: action }, { name: "minutes", value: 2 }], n);
  await invoke(worker, env, await signed(reminder("set", 10)));
  await invoke(worker, env, await signed(reminder("set", 11)));
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM edge_reminders").get().count, 1);
  await invoke(worker, env, await signed(reminder("cancel", 12)));
  await invoke(worker, env, await signed(reminder("set", 13)));
  await invoke(worker, env, await signed(reminder("cancel", 12)));
  assert.equal(db.prepare("SELECT status FROM edge_reminders WHERE id = ?").get(idFor(13)).status, "pending");
  await worker.scheduled({}, env);
  assert.equal(calls.filter(c => c.url.endsWith("/users/@me/channels")).length, 0);
  time += 120000;
  await Promise.all([worker.scheduled({}, env), worker.scheduled({}, env)]);
  await worker.scheduled({}, env);
  assert.equal(calls.filter(c => c.url.endsWith(`/channels/${channel}/messages`)).length, 1);
  assert.equal(db.prepare("SELECT status FROM edge_reminders WHERE id = ?").get(idFor(13)).status, "sent");
  assert.equal(db.prepare("SELECT last_tick FROM edge_scheduler").get().last_tick, time);
});

test("failed or ambiguous sends are not retried by later cron ticks", async t => {
  const { db, binding } = createTestDb(); t.after(() => db.close());
  let time = now, attempts = 0;
  const worker = createWorker(async (url) => {
    if (url.endsWith("/users/@me/channels")) { attempts++; return new Response("", { status: 403 }); }
    return Response.json({});
  }, () => time);
  const env = envFor(binding);
  await invoke(worker, env, await signed(interaction("edge-reminder", [{ name: "action", value: "set" }, { name: "minutes", value: 1 }], 25)));
  time += 60000;
  await worker.scheduled({}, env);
  await worker.scheduled({}, env);
  assert.equal(attempts, 1);
  assert.equal(db.prepare("SELECT status FROM edge_reminders").get().status, "failed");
});

test("experimental command names are separate from production names", () => {
  assert.equal(new Set(commands.map(c => c.name)).size, commands.length);
  assert.ok(commands.every(c => c.name.startsWith("edge-")));
});

test("profile onboarding is resumable, validated and durable across Worker instances", async t => {
  const { db, binding } = createTestDb(); t.after(() => db.close());
  const { calls, network } = mockNetwork();
  const env = envFor(binding);
  const command = async (name, options, n) => {
    const result = await invoke(createWorker(network, () => now), env,
      await signed(interaction(name, Object.entries(options).map(([name, value]) => ({ name, value })), n)));
    assert.equal(result.body.type, 5); assert.equal(result.body.data.flags, 64);
    return calls.at(-1).body.content;
  };
  assert.match(await command("edge-profile", {}, 40), /haven't registered/);
  assert.match(await command("edge-settings", { minutes: 30 }, 41), /start first/);
  assert.match(await command("edge-start", { level: "INTERMEDIATE", languages: "Java, C#" }, 42), /Onboarding incomplete/);
  assert.match(await command("edge-start", { interests: "DSA", goals: "Interview prep", minutes: 90, timezone: "Asia/Kolkata" }, 43), /Onboarding complete/);
  assert.match(await command("edge-profile", {}, 44), /Daily commitment: 90 minutes/);
  assert.match(await command("edge-settings", { minutes: 45 }, 45), /45 minutes/);
  assert.match(await command("edge-settings", { minutes: 90 }, 43), /45 minutes/);
  assert.match(await command("edge-settings", { timezone: "Invalid/Zone" }, 46), /Invalid preference/);
  assert.match(await command("edge-profile", {}, 47), /Asia\/Kolkata/);
  const row = db.prepare("SELECT * FROM developer_profiles WHERE user_id = ?").get(user);
  assert.equal(row.languages, "Java, C#");
  assert.equal(row.daily_minutes, 45);
  assert.equal(row.timezone, "Asia/Kolkata");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM developer_profiles").get().n, 1);
  const other = { ...interaction("edge-profile", [], 48), member: { user: { id: channel } } };
  const denied = await invoke(createWorker(network, () => now), env, await signed(other));
  assert.match(denied.body.data.content, /restricted/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM developer_profiles").get().n, 1);
});

test("skill tracking supports case-insensitive edits, replay protection, limits and isolation", async t => {
  const { db, binding } = createTestDb(); t.after(() => db.close());
  const { calls, network } = mockNetwork();
  const env = envFor(binding);
  const worker = createWorker(network, () => now);
  const cmd = async (name, data, n) => {
    await invoke(worker, env, await signed(interaction(name, Object.entries(data).map(([name,value])=>({name,value})), n)));
    return calls.at(-1).body.content;
  };
  assert.match(await cmd("edge-skill", { action: "list" }, 49), /start/);
  await cmd("edge-start", {}, 50);
  const skill = (action, name, level, id) => cmd("edge-skill", { action, name, ...(level ? { level } : {}) }, id);
  assert.match(await skill("set", "Java", "BEGINNER", 51), /Skill saved/);
  assert.match(await skill("set", "java", "ADVANCED", 52), /ADVANCED/);
  assert.match(await skill("remove", "JAVA", null, 53), /removed/);
  assert.match(await skill("set", "Java", "BEGINNER", 51), /already processed/);
  assert.match(await cmd("edge-skill", { action: "list" }, 54), /No skills/);
  assert.match(await skill("remove", "SQL", null, 56), /removed/);
  assert.match(await skill("set", "SQL", "BEGINNER", 55), /already processed/);
  assert.match(await skill("set", "Java", "EXPERT", 57), /EXPERT/);
  for(let i=0;i<19;i++) assert.match(await skill("set", "Skill " + i, "BEGINNER", 60+i), /saved/);
  assert.match(await skill("set", "Overflow", "BEGINNER", 80), /limit reached/);
  assert.match(await skill("set", "Java", "INTERMEDIATE", 81), /saved/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM developer_skills WHERE user_id = ? AND active = 1").get(user).n,20);
  const list = await cmd("edge-skill", { action: "list" }, 82);
  assert.match(list, /Java: INTERMEDIATE/);
  assert.doesNotMatch(list, /Overflow/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM developer_skills WHERE user_id != ?").get(user).n,0);
});

test("AI setup modal is signed, encrypted at rest, validated before selection, and history is opt-in", async t => {
  const {db,binding}=createTestDb(); t.after(()=>db.close());
  const {calls,network}=mockNetwork();
  const env={...envFor(binding),AI_ENCRYPTION_KEY:"ab".repeat(32)};
  const worker=createWorker(network,()=>now);
  const command=async (name,options,n)=>{
    const result=await invoke(worker,env,await signed(interaction(name,Object.entries(options).map(([name,value])=>({name,value})),n)));
    return result.body.type===9?result.body:calls.at(-1).body.content;
  };
  const ai=(action,name,n)=>command("edge-ai",{action,...(name?{name}:{})},n);
  const modal=await ai("setup",null,100);
  assert.equal(modal.type,9);
  assert.equal(modal.data.components.length,4);
  const key="fake-disposable-provider-key";
  const submit={...interaction("unused",[],101),type:5,data:{custom_id:modal.data.custom_id,components:
    Object.entries({name:"My Groq",provider:"groq",model:"fake-model",key}).map(([custom_id,value])=>({type:18,component:{type:4,custom_id,value}}))}};
  await invoke(worker,env,await signed(submit));
  const saved=db.prepare("SELECT * FROM edge_ai_configs").get();
  assert.ok(saved.sealed_key.startsWith("v1."));
  assert.ok(!JSON.stringify(saved).includes(key));
  assert.doesNotMatch(calls.at(-1).body.content,/fake-disposable-provider-key/);
  assert.match(await ai("select","my groq",102),/test required/i);
  assert.match(await ai("test","my groq",103),/passed/);
  assert.match(await ai("select","my groq",104),/Selected/);
  assert.match(await ai("list",null,105),/my groq.*validated.*selected/);
  await command("edge-ask",{question:"First question"},106);
  assert.equal(db.prepare("SELECT history_json FROM edge_ai_preferences").get().history_json,"[]");
  assert.match(await ai("history-on",null,107),/History enabled/);
  await command("edge-ask",{question:"Second question"},108);
  await command("edge-ask",{question:"Third question"},109);
  const answerCalls=calls.filter(c=>c.url.includes("api.groq.com"));
  assert.equal(answerCalls.at(-1).body.messages[1].content,"Second question");
  assert.equal(answerCalls.at(-1).body.messages.at(-1).content,"Third question");
  assert.match(await ai("history-clear",null,110),/updated/);
  assert.equal(db.prepare("SELECT history_json FROM edge_ai_preferences").get().history_json,"[]");
  assert.match(await ai("disable",null,111),/updated/);
  assert.match(await command("edge-ask",{question:"Blocked"},112),/disabled/);
  await ai("enable",null,113);
  await ai("remove","my groq",114);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_ai_configs").get().n,0);
  assert.match(await command("edge-ask",{question:"No silent fallback"},115),/disabled/);
  const denied=await invoke(worker,env,await signed({...submit,id:idFor(116),member:{user:{id:channel}}}));
  assert.match(denied.body.data.content,/restricted/);
});

test("AI connection test distinguishes decryption failures and upstream quota without leaking a key",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env={...envFor(binding),AI_ENCRYPTION_KEY:"ab".repeat(32)};
  const calls=[];
  let providerRequests=0;
  const network=async(url,init)=>{
    if(url.includes("api.groq.com")){providerRequests++;return Response.json({error:{message:"secret provider detail"}},{status:429});}
    calls.push(displayed(JSON.parse(init.body)));return Response.json({});
  };
  const worker=createWorker(network,()=>now);
  const payload={...interaction("unused",[],180),type:5,data:{custom_id:"edge-ai-setup-v1",components:
    Object.entries({name:"edge",provider:"groq",model:"openai/gpt-oss-120b",key:"private-test-key"}).map(([custom_id,value])=>({type:18,component:{type:4,custom_id,value}}))}};
  await invoke(worker,env,await signed(payload));
  const testCmd=n=>interaction("edge-ai",[{name:"action",value:"test"},{name:"name",value:"edge"}],n);
  await invoke(worker,{...env,AI_ENCRYPTION_KEY:"cd".repeat(32)},await signed(testCmd(181)));
  assert.match(calls.at(-1).content,/cannot decrypt/);
  assert.equal(providerRequests,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_ai_requests").get().n,0);
  await invoke(worker,env,await signed(testCmd(182)));
  assert.match(calls.at(-1).content,/HTTP 429.*quota/);
  assert.doesNotMatch(calls.at(-1).content,/secret provider detail|private-test-key/);
  assert.equal(providerRequests,1);
  assert.equal(db.prepare("SELECT validated FROM edge_ai_configs").get().validated,0);
});

test("roadmap creation uses profile context, validates output and keeps milestone completion idempotent",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),calls=[];
  let aiCalls=0,invalid=false;
  const network=async(url,init)=>{
    const body=JSON.parse(init.body);
    if(url.includes("api.groq.com")){
      aiCalls++;
      assert.match(body.messages.at(-1).content,/Java/);
      return Response.json({choices:[{message:{content:invalid?"not JSON":JSON.stringify({milestones:[{title:"Arrays",description:"Practice iteration."},{title:"Maps",description:"Build frequency maps."}]})}}]});
    }
    calls.push(displayed(body));return Response.json({});
  };
  const cmd=async(name,options,n)=>{
    await invoke(createWorker(network,()=>now),env,await signed(interaction(name,Object.entries(options).map(([name,value])=>({name,value})),n)));
    return calls.at(-1).content;
  };
  await cmd("edge-start",{level:"INTERMEDIATE",languages:"Java",minutes:90,goals:"DSA"},200);
  assert.match(await cmd("edge-roadmap",{action:"create",weeks:2},201),/90 min\/day/);
  const id=db.prepare("SELECT id FROM edge_roadmaps").get().id;
  assert.match(await cmd("edge-roadmap",{action:"complete",week:1,plan:id},202),/1\/2 milestones/);
  assert.match(await cmd("edge-roadmap",{action:"complete",week:1,plan:id},203),/already completed/);
  assert.match(await cmd("edge-roadmap",{action:"complete",week:2,plan:"bad"},204),/valid week/);
  assert.match(await cmd("edge-progress",{},205),/1\/2 milestones/);
  invalid=true;
  assert.match(await cmd("edge-roadmap",{action:"create",weeks:2},206),/invalid roadmap/);
  assert.equal(db.prepare("SELECT completed_mask FROM edge_roadmaps").get().completed_mask,1);
  assert.equal(aiCalls,2);
});

test("practice generates, hints without AI, records only review metadata and adapts difficulty",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),calls=[],prompts=[];
  const network=async(url,init)=>{
    const body=JSON.parse(init.body);
    if(url.includes("api.groq.com")){
      const prompt=body.messages.at(-1).content;prompts.push(prompt);
      const result=prompt.startsWith("Perform static")?{score:90,feedback:"Good handling of duplicates."}:
        {title:"Count frequencies",prompt:"Count occurrences of integers.",example:"[1,1,2]",hints:["Use a map","Iterate once","Update counts"]};
      return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
    }
    calls.push(displayed(body));return Response.json({});
  };
  const worker=createWorker(network,()=>now);
  const cmd=async(name,options,n)=>{
    await invoke(worker,env,await signed(interaction(name,Object.entries(options).map(([name,value])=>({name,value})),n)));
    return calls.at(-1).content;
  };
  await cmd("edge-start",{level:"BEGINNER"},220);
  assert.match(await cmd("edge-practice",{action:"start",topic:"Arrays"},221),/easy/);
  const exercise=db.prepare("SELECT id FROM edge_exercises").get().id;
  assert.match(await cmd("edge-practice",{action:"hint",hint:2},222),/Iterate once/);
  assert.equal(prompts.length,1);
  assert.match(await cmd("edge-practice",{action:"submit",exercise,solution:"unique-private-code"},223),/90\/100.*static feedback/);
  assert.match(await cmd("edge-practice",{action:"submit",exercise,solution:"unique-private-code"},223),/already processed/);
  const row=db.prepare("SELECT * FROM edge_practice_reviews").get();
  assert.equal(row.score,90);
  assert.doesNotMatch(JSON.stringify(row),/unique-private-code|Good handling/);
  assert.match(await cmd("edge-practice",{action:"start",topic:"arrays"},224),/medium/);
  assert.match(prompts.at(-1),/"difficulty":"medium"/);
  assert.match(await cmd("edge-progress",{},225),/AI reviews: 1/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_ai_requests").get().n,3);
  const denied=await invoke(worker,env,await signed({...interaction("edge-progress",[],226),member:{user:{id:channel}}}));
  assert.match(denied.body.data.content,/restricted/);
});

test("flashcards generate atomically; reveal, review and analytics persist without extra AI calls",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),calls=[];
  let time=now,aiCalls=0,invalid=false;
  const network=async(url,init)=>{
    if(url.includes("api.groq.com")){
      aiCalls++;
      return Response.json({choices:[{message:{content:invalid?"bad JSON":JSON.stringify({cards:[
        {question:"What is a stack?",answer:"LIFO"},
        {question:"What is a queue?",answer:"FIFO"}
      ]})}}]});
    }
    calls.push(displayed(JSON.parse(init.body)));return Response.json({});
  };
  const worker=createWorker(network,()=>time);
  const cmd=async(name,options,n)=>{
    await invoke(worker,env,await signed(interaction(name,Object.entries(options).map(([name,value])=>({name,value})),n),time));
    return calls.at(-1).content;
  };
  assert.match(await cmd("edge-flashcards",{action:"generate",topic:"DSA",count:2},240),/Saved 2/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_revision_cards").get().n,2);
  const card=db.prepare("SELECT id FROM edge_revision_cards ORDER BY id LIMIT 1").get().id;
  assert.match(await cmd("edge-revision",{action:"due"},241),/What is a stack/);
  assert.doesNotMatch(calls.at(-1).content,/LIFO/);
  assert.match(await cmd("edge-revision",{action:"reveal",card},242),/LIFO/);
  assert.match(await cmd("edge-revision",{action:"rate",card,version:0,rating:"good"},243),/Review recorded/);
  assert.match(await cmd("edge-revision",{action:"rate",card,version:0,rating:"good"},243),/not due/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_revision_reviews").get().n,1);
  assert.equal(db.prepare("SELECT due_at FROM edge_revision_cards WHERE id=?").get(card).due_at,now+86400000);
  assert.match(await cmd("edge-revision",{action:"stats"},244),/due now: 1; due in next 24h: 1/);
  assert.match(await cmd("edge-flashcards",{action:"create",topic:"Java",question:"What is JVM?",answer:"Java Virtual Machine"},245),/Saved 1/);
  await cmd("edge-flashcards",{action:"create",topic:"Java",question:"What is JVM?",answer:"Java Virtual Machine"},245);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_revision_cards").get().n,3);
  invalid=true;
  assert.match(await cmd("edge-flashcards",{action:"generate",topic:"DSA",count:2},246),/invalid flashcards/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_revision_cards").get().n,3);
  time+=86400000;
  assert.match(await cmd("edge-revision",{action:"rate",card,version:1,rating:"again"},247),/Review recorded/);
  assert.equal(db.prepare("SELECT due_at FROM edge_revision_cards WHERE id=?").get(card).due_at,time+600000);
  assert.equal(aiCalls,2);
  await cmd("edge-flashcards",{action:"remove",card},248);
  assert.equal(db.prepare("SELECT active FROM edge_revision_cards WHERE id=?").get(card).active,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_revision_reviews").get().n,2);
});

test("interactive home buttons and modals preserve Discord authorization and private navigation",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),payloads=[];
  const worker=createWorker(async(url,init)=>{payloads.push(JSON.parse(init.body));return Response.json({});},()=>now);
  const slash=(name,options,n)=>interaction(name,Object.entries(options).map(([name,value])=>({name,value})),n);
  const click=(id,n)=>({...interaction("unused",[],n),type:3,data:{component_type:2,custom_id:id}});
  const submit=(id,values,n)=>({...interaction("unused",[],n),type:5,data:{custom_id:id,components:Object.entries(values).map(([custom_id,value])=>({type:18,component:{type:4,custom_id,value}}))}});
  const latest=()=>payloads.at(-1);
  const ids=()=>flatten(latest().components).map(c=>c.custom_id).filter(Boolean);
  const call=async p=>invoke(worker,env,await signed(p));
  const home=await call(slash("edge-home",{},260));
  assert.equal(home.body.type,5);assert.equal(home.body.data.flags,64);
  assert.equal(latest().content,null);
  assert.equal(latest().flags,32768);
  assert.match(viewText(latest()),/Your developer workspace/);
  assert.ok(ids().includes("tars:profile"));
  assert.ok(latest().components.length<=5);
  assert.equal((await call(click("tars:profile",261))).body.type,6);
  assert.ok(ids().includes("tars:form:profile"));
  const form=await call(click("tars:form:profile",262));
  assert.equal(form.body.type,9);
  assert.equal(form.body.data.components.length,5);
  const saved=await call(submit(form.body.data.custom_id,{level:"Intermediate",languages:"Java",interests:"DSA",goals:"Interview prep",minutes:"90"},263));
  assert.equal(saved.body.type,5);assert.equal(saved.body.data.flags,64);
  assert.match(viewText(latest()),/Onboarding complete/);
  assert.match(viewText(latest()),/Daily commitment: 90 minutes/);
  const denied=await call({...click("tars:dailyoff",264),member:{user:{id:channel}}});
  assert.match(denied.body.data.content,/restricted/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_daily_preferences").get().n,0);
  assert.match((await call(click("tars:unknown",265))).body.data.content,/no longer available/);
  const invalid=await call(submit("tars:m:unknown",{},266));
  assert.match(invalid.body.data.content,/no longer available/);

  // Navigate to flashcards, create via modal, then reveal and rate by buttons.
  await call(click("tars:cards",267));
  const create=await call(click("tars:form:manual",268));
  assert.equal(create.body.type,9);
  await call(submit(create.body.data.custom_id,{topic:"Java",question:"What is JVM?",answer:"Java Virtual Machine"},269));
  await call(click("tars:due",270));
  assert.ok(!JSON.stringify(latest().components).includes("Java Virtual Machine"));
  const reveal=ids().find(x=>x.startsWith("tars:reveal:"));
  assert.ok(reveal);
  await call(click(reveal,271));
  assert.match(viewText(latest()),/Answer: Java Virtual Machine/);
  const good=ids().find(x=>x.endsWith(":good"));
  assert.ok(good);
  await call(click(good,272));
  assert.match(viewText(latest()),/Review recorded/);
  await call(click(good,273));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_revision_reviews").get().n,1);
  for(const body of payloads){
    assert.equal(body.allowed_mentions.parse.length,0);
    assert.ok(flatten(body.components).length<=40);
    for(const r of flatten(body.components).filter(c=>c.type===1)){assert.ok(r.components.length<=5);for(const control of r.components)if(control.custom_id)assert.ok(control.custom_id.length<=100);}
  }
});

test("coding library navigates using signed dropdowns, imports via modal and logs unique solves",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),payloads=[];
  const worker=createWorker(async(url,init)=>{payloads.push(JSON.parse(init.body));return Response.json({});},()=>now);
  const call=async p=>invoke(worker,env,await signed(p));
  const click=(id,n)=>({...interaction("unused",[],n),type:3,data:{component_type:2,custom_id:id}});
  const choose=(id,value,n)=>({...interaction("unused",[],n),type:3,data:{component_type:3,custom_id:id,values:[value]}});
  const submit=(id,values,n)=>({...interaction("unused",[],n),type:5,data:{custom_id:id,components:Object.entries(values).map(([custom_id,value])=>({type:18,component:{type:4,custom_id,value}}))}});
  const latest=()=>payloads.at(-1);
  const has=id=>flatten(latest().components).some(c=>c.custom_id===id);
  assert.equal((await call(click("tars:sheets",300))).body.type,6);
  assert.ok(has("tars:sheetcatalog"));
  await call(choose("tars:sheetcatalog","tars-starter",301));
  assert.ok(has("tars:sheetfollow:tars-starter"));
  await call(click("tars:sheetfollow:tars-starter",302));
  const sheet=db.prepare("SELECT id FROM edge_sheets WHERE catalog_id='tars-starter'").get().id;
  assert.match(viewText(latest()),/0\/9/);
  await call(choose("tars:sheetproblem:"+sheet,"1",303));
  assert.ok(has("tars:sheetsolve:"+sheet+":1"));
  await call(click("tars:sheetsolve:"+sheet+":1",304));
  assert.match(viewText(latest()),/self-reported/);
  await call(click("tars:sheetsolve:"+sheet+":1",305));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_problem_solves").get().n,1);
  const custom=await call(click("tars:form:sheetcustom",306));
  await call(submit(custom.body.data.custom_id,{title:"My interview prep"},307));
  const id=db.prepare("SELECT id FROM edge_sheets WHERE catalog_id IS NULL").get().id;
  const form=await call(click("tars:form:sheetimport:"+id,308));
  assert.equal(form.body.type,9);
  await call(submit(form.body.data.custom_id,{links:"https://leetcode.com/problems/two-sum/ https://codeforces.com/contest/4/problem/A",topic:"Arrays",difficulty:"easy"},309));
  assert.match(viewText(latest()),/Added \*\*2\*\*/);
  await call(click("tars:sheetview:"+id,310));
  assert.match(viewText(latest()),/1\/2/);
  await call(choose("tars:sheettopic:"+id,"Arrays",311));
  assert.match(viewText(latest()),/Arrays · Page/);
  await call(click("tars:sheetnext:"+id,312));
  assert.match(viewText(latest()),/Codeforces 4A/);
  const denied=await call({...choose("tars:sheetopen",id,313),member:{user:{id:channel}}});
  assert.match(denied.body.data.content,/restricted/);
  for(const body of payloads){
    assert.equal(body.flags,32768);
    assert.equal(body.content,null);
    assert.equal(body.embeds,null);
    assert.ok(flatten(body.components).length<=40);
    for(const c of flatten(body.components)){
      if(c.custom_id)assert.ok(c.custom_id.length<=100);
      if(c.type===3)assert.ok(c.options.length<=25);
    }
  }
});

test("signed progression buttons, solve modal, account modal and rank views",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),payloads=[];
  const worker=createWorker(async(url,init)=>{payloads.push(JSON.parse(init.body));return Response.json({});},()=>now);
  const call=async p=>invoke(worker,env,await signed(p));
  const click=(id,n)=>({...interaction("unused",[],n),type:3,data:{component_type:2,custom_id:id}});
  const submit=(id,values,n)=>({...interaction("unused",[],n),type:5,data:{custom_id:id,components:Object.entries(values).map(([custom_id,value])=>({type:18,component:{type:4,custom_id,value}}))}});
  const latest=()=>payloads.at(-1);
  const has=id=>flatten(latest().components).some(c=>c.custom_id===id);
  await call(interaction("edge-home",[],400));assert.ok(has("tars:rank"));
  await call(click("tars:rank",401));assert.match(viewText(latest()),/Level 1 · Explorer/);
  const modal=await call(click("tars:form:logsolve",402));assert.equal(modal.body.type,9);
  await call(submit(modal.body.data.custom_id,{url:"https://leetcode.com/problems/two-sum/"},403));
  assert.match(viewText(latest()),/\+5 personal XP/);
  await call(click("tars:rank",404));assert.match(viewText(latest()),/5 XP/);
  await call(click("tars:badges",405));assert.match(viewText(latest()),/First Steps/);assert.match(viewText(latest()),/1\/8/);
  await call(click("tars:platforms",406));
  const link=await call(click("tars:form:linklc",407));assert.equal(link.body.type,9);
  await call(submit(link.body.data.custom_id,{handle:"test-user"},408));
  assert.match(viewText(latest()),/not ownership verified/);
  const denied=await call({...click("tars:cfverify",409),member:{user:{id:channel}}});assert.match(denied.body.data.content,/restricted/);
  for(const body of payloads){assert.equal(body.flags,32768);assert.ok(flatten(body.components).length<=40);assert.equal(body.allowed_mentions.parse.length,0);}
});

test("signed authorized sheet URL modal builds a sheet without fetching publisher pages",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),payloads=[];let downloads=0;
  const worker=createWorker(async(url,init)=>{
    if(url.startsWith("https://raw.githubusercontent.com/")){downloads++;assert.equal(init.redirect,"manual");return new Response("url,topic,difficulty\nhttps://leetcode.com/problems/two-sum/,Arrays,easy");}
    payloads.push(JSON.parse(init.body));return Response.json({});
  },()=>now);
  const call=async p=>invoke(worker,env,await signed(p));
  const click=(id,n)=>({...interaction("unused",[],n),type:3,data:{component_type:2,custom_id:id}});
  const submit=(id,values,n)=>({...interaction("unused",[],n),type:5,data:{custom_id:id,components:Object.entries(values).map(([custom_id,value])=>({type:18,component:{type:4,custom_id,value}}))}});
  await call(interaction("edge-sheet",[{name:"action",value:"explore"}],420));
  assert.ok(flatten(payloads.at(-1).components).some(c=>c.custom_id==="tars:form:sheeturl"));
  const form=await call(click("tars:form:sheeturl",421));
  assert.equal(form.body.type,9);
  const values={title:"My own list",source:"https://github.com/example-owner/example-repo/blob/main/problems.csv",permission:"NO"};
  await call(submit(form.body.data.custom_id,values,422));assert.equal(downloads,0);
  await call(submit(form.body.data.custom_id,{...values,permission:"YES"},423));assert.equal(downloads,1);
  assert.match(viewText(payloads.at(-1)),/1\*\* new problems/);
  const id=db.prepare("SELECT id FROM edge_sheets").get().id;
  await call(click("tars:sheetview:"+id,424));
  assert.match(viewText(payloads.at(-1)),/0\/1/);
  assert.ok(flatten(payloads.at(-1).components).some(c=>c.custom_id==="tars:form:sheeturl:"+id));
  for(const body of payloads)assert.ok(flatten(body.components).length<=40);
});

test("signed community UI permits explicitly invited testers without opening the server",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env={...envFor(binding),TEST_ADDITIONAL_USER_IDS:channel},payloads=[];
  const worker=createWorker(async(url,init)=>{payloads.push(JSON.parse(init.body));return Response.json({});},()=>now);
  const call=async p=>invoke(worker,env,await signed(p));
  const click=(id,n,who=user)=>({...interaction("unused",[],n),member:{user:{id:who}},type:3,data:{component_type:2,custom_id:id}});
  const submit=(id,values,n,who=user)=>({...interaction("unused",[],n),member:{user:{id:who}},type:5,data:{custom_id:id,components:Object.entries(values).map(([custom_id,value])=>({type:18,component:{type:4,custom_id,value}}))}});
  const latest=()=>payloads.at(-1);
  const has=id=>flatten(latest().components).some(c=>c.custom_id===id);
  await call(interaction("edge-home",[],450));assert.ok(has("tars:community"));
  await call(click("tars:community",451));assert.match(viewText(latest()),/coding arena/);
  const form=await call(click("tars:form:commenroll",452));assert.equal(form.body.type,9);
  await call(submit(form.body.data.custom_id,{alias:"Tester One",global:"NO"},453));
  assert.match(viewText(latest()),/Community profile ready/);
  const extra=await call(click("tars:form:commenroll",454,channel));assert.equal(extra.body.type,9);
  await call(submit(extra.body.data.custom_id,{alias:"Tester Two",global:"YES"},455,channel));
  await call(click("tars:commboard",456));assert.match(viewText(latest()),/Tester Two/);
  const denied=await call(click("tars:community",457,"123456789012345699"));
  assert.match(denied.body.data.content,/restricted/);
  const cross=await call({...click("tars:community",458,channel),guild_id:"123456789012345699"});
  assert.match(cross.body.data.content,/restricted/);
  db.prepare("INSERT INTO edge_platform_accounts(user_id,platform,handle,handle_key,active,verified_at) VALUES(?,'codeforces','demo','demo',1,?)").run(user,now-1000);
  await call(click("tars:community",459));
  const join=flatten(latest().components).find(c=>c.custom_id?.startsWith("tars:commjoin:"));
  assert.ok(join);
  await call(click(join.custom_id,460));assert.match(viewText(latest()),/Challenge joined/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_community_entries").get().n,1);
  await call(click("tars:commleave",461));
  assert.equal(db.prepare("SELECT active FROM edge_community_members WHERE user_id=?").get(user).active,0);
  for(const body of payloads){
    assert.equal(body.flags,32768);
    assert.ok(flatten(body.components).length<=40);
    assert.equal(body.allowed_mentions.parse.length,0);
    const ids=flatten(body.components).flatMap(c=>c.custom_id?[c.custom_id]:[]);
    assert.ok(ids.every(id=>id.length<=100));
    assert.equal(new Set(ids).size,ids.length,"Discord rejects duplicate component custom IDs");
  }
});


test("community enrollment survives a Discord rich-payload rejection without rerunning enrollment",async t=>{
  const {db,binding}=createTestDb();t.after(()=>db.close());
  const env=envFor(binding),payloads=[];
  const worker=createWorker(async(url,init)=>{
    assert.equal(init.method,"PATCH");
    const body=JSON.parse(init.body);payloads.push(body);
    return payloads.length===1?Response.json({code:50035},{status:400}):Response.json({});
  },()=>now);
  const submitted={...interaction("unused",[],470),type:5,data:{custom_id:"tars:m:commenroll",components:[{type:18,component:{type:4,custom_id:"alias",value:"Tester"}},{type:18,component:{type:4,custom_id:"global",value:"NO"}}]}};
  const result=await invoke(worker,env,await signed(submitted));
  assert.equal(result.body.type,5);
  assert.equal(payloads.length,2);
  const ids=flatten(payloads[0].components).flatMap(c=>c.custom_id?[c.custom_id]:[]);
  assert.equal(new Set(ids).size,ids.length);
  assert.match(viewText(payloads[1]),/Community profile ready/);
  assert.match(viewText(payloads[1]),/interactive layout could not be displayed/);
  assert.deepEqual(flatten(payloads[1].components).flatMap(c=>c.custom_id?[c.custom_id]:[]),["tars:home"]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM edge_community_members").get().n,1);
});
