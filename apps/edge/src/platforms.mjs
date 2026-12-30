import {leetcodeApiBase,lcGate,lcProfile,syncLeetCode} from "./leetcode.mjs";
import {problemIdentity} from "./sheets.mjs";
import {verifiedXp} from "./progression.mjs";
import {button,row,container,textDisplay,separator,linkButton,v2,clean} from "./discord-v2.mjs";
const DAY=86400000,VALIDITY=30*DAY,PROOF_TTL=30*60000,MANUAL_GAP=120000;
const color=0x5865F2,green=0x14B8A6,warning=0xF59E0B,muted=0x64748B;
const opt=(i,n)=>i.data?.options?.find(o=>o.name===n)?.value;
const allowed=p=>p==="codeforces"||p==="leetcode";
const validHandle=h=>typeof h==="string"&&/^[A-Za-z0-9_.-]{1,40}$/.test(h);
const actions=["list","link","verify","sync","unlink"];
export const platformCommand={name:"edge-platform",description:"Link coding profiles and sync recent solves",options:[
  {name:"action",description:"Platform action",type:3,required:true,choices:actions.map(value=>({name:value,value}))},
  {name:"platform",description:"Coding platform",type:3,choices:[{name:"Codeforces",value:"codeforces"},{name:"LeetCode",value:"leetcode"}]},
  {name:"handle",description:"Public profile username",type:3,max_length:40},
  {name:"page",description:"Codeforces history page (100 submissions per page)",type:4,min_value:1,max_value:100}
]};
export const solveCommand={name:"edge-solve",description:"Log a solved problem on a supported coding platform",options:[{name:"url",description:"Direct HTTPS problem URL",type:3,required:true,max_length:500}]};
const account=(db,user,p)=>db.prepare("SELECT * FROM edge_platform_accounts WHERE user_id=? AND platform=?").bind(user,p).first();
const nav=()=>row(button("My accounts","platforms"),button("My rank","rank",1),button("Home","home"));
const notice=(title,msg,accent=color,controls=[])=>v2(container(accent,textDisplay(`## ${title}\n${msg}`),...(controls.length?[separator(),row(...controls)]:[])),container(muted,nav()));
const verified=(a,now)=>a?.active===1&&a.verified_at!==null&&now-a.verified_at<VALIDITY;
const profileUrl=(p,h)=>p==="codeforces"?`https://codeforces.com/profile/${encodeURIComponent(h)}`:`https://leetcode.com/u/${encodeURIComponent(h)}/`;
async function gate(db,now){
  const r=await db.prepare("UPDATE edge_cf_api_gate SET next_at=? WHERE id=1 AND next_at<=?").bind(now+2100,now).run();
  return r.meta.changes===1;
}
// Read only official public API responses; fixed host, no secrets, no redirects.
async function cf(request,method,params){
  if(!["user.info","user.status"].includes(method))throw new Error("Bad method");
  const url="https://codeforces.com/api/"+method+"?"+new URLSearchParams(params);
  const response=await request(url,{method:"GET",headers:{Accept:"application/json"},redirect:"manual",signal:AbortSignal.timeout(8000)});
  // Older Workers compatibility dates reject redirect:"error". Never follow redirects.
  if(response.redirected||response.status>=300&&response.status<400||!response.ok)throw new Error("Upstream unavailable");
  const reader=response.body?.getReader();
  if(!reader)throw new Error("Empty API response");
  const decoder=new TextDecoder();let text="",size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024*1024){await reader.cancel();throw new Error("Response too large");}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
  const body=JSON.parse(text);if(body.status!=="OK"||!Array.isArray(body.result))throw new Error("Upstream rejected request");return body.result;
}
function proofCard(a){
  if(a.platform==="leetcode")return notice("Connect LeetCode",`**@${clean(a.handle)}** · Ownership check\nOpen your LeetCode profile, edit your public About Me field, temporarily save this exact code, then verify.\n\n\`${a.proof}\`\n\n-# Code expires <t:${Math.floor(a.proof_expires_at/1000)}:R>. Restore your About Me after verification.`,color,[linkButton("Open profile",profileUrl("leetcode",a.handle)),button("Verify ownership","lcverify",1)]);
  return notice("Connect Codeforces",`**@${clean(a.handle)}** · Ownership check\n1. Open your Codeforces profile settings.\n2. Temporarily set the public **Organization** field (or first name, if unavailable) to this exact code:\n\n\`${a.proof}\`\n\n3. Save and press Verify. You can restore the previous profile field afterward.\n-# Code expires <t:${Math.floor(a.proof_expires_at/1000)}:R>. No password or API key is needed.`,color,[linkButton("Profile settings","https://codeforces.com/settings/social"),button("Verify ownership","cfverify",1)]);
}
async function accountView(db,user,now,env={}){
  const cfAccount=await account(db,user,"codeforces"),lc=await account(db,user,"leetcode");
  const lcEnabled=!!leetcodeApiBase(env);
  return v2(container(color,textDisplay("## 🔗 Coding accounts\nConnect platforms and keep personal progress in one place."),separator(),
    textDisplay("### Codeforces\n"+(verified(cfAccount,now)?`✅ Verified · **@${clean(cfAccount.handle)}**\n-# Last sync: ${cfAccount.last_sync?`<t:${Math.floor(cfAccount.last_sync/1000)}:R>`:"not yet"} · Daily automatic sync enabled`:cfAccount?.proof&&cfAccount.proof_expires_at>now?`🟡 Ownership pending · @${clean(cfAccount.handle)}`:cfAccount?.verified_at?"Ownership renewal required or disconnected":"Not connected")),
    row(button("Connect / renew","form:linkcf",1),button("Verify","cfverify",2,!(cfAccount?.proof&&cfAccount.proof_expires_at>now)),button("Sync recent","cfsync",3,!verified(cfAccount,now)),button("Disconnect","cfunlink",4,!cfAccount)),
    ...(cfAccount?[row(linkButton("View Codeforces profile",profileUrl("codeforces",cfAccount.handle)))]:[])),
    container(green,textDisplay("### LeetCode\n"+(lcEnabled?(verified(lc,now)?`✅ Ownership verified · **@${clean(lc.handle)}**\n-# Last sync: ${lc.last_sync?`<t:${Math.floor(lc.last_sync/1000)}:R>`:"not yet"} · Personal progress only`:lc?.proof&&lc.proof_expires_at>now?`🟡 Ownership pending · @${clean(lc.handle)}`:"Connect or renew to sync"):((lc?.active?`**@${clean(lc.handle)}** · Username saved (not ownership verified for sync)`:"Not connected")+"\n-# Manual solve logging only; approved sync service not configured."))),
    lcEnabled?row(button("Connect / renew","form:linklc",1),button("Verify","lcverify",2,!(lc?.proof&&lc.proof_expires_at>now)),button("Sync recent","lcsync",3,!verified(lc,now)),button("Disconnect","lcunlink",4,!lc)):row(button("Save username","form:linklc",1),button("Disconnect","lcunlink",4,!lc?.active)),
    ...(lc?[row(linkButton("Open profile",profileUrl("leetcode",lc.handle)))]:[])),
    container(muted,row(button("Log a problem","form:logsolve",1),button("My rank","rank"),button("Home","home"))));
}
async function link(db,user,p,handle,now,env){
  if(!validHandle(handle)||handle==="."||handle==="..")return notice("Invalid username","Enter a public username with letters, numbers, dots, underscores or hyphens.",warning);
  const key=handle.toLowerCase(),a=await account(db,user,p);
  if(p==="leetcode"&&!leetcodeApiBase(env)){
    if(a?.verified_at!=null)return accountView(db,user,now,env);
    await db.prepare(`INSERT INTO edge_platform_accounts(user_id,platform,handle,handle_key,active) VALUES(?,?,?,?,1)
      ON CONFLICT(user_id,platform) DO UPDATE SET handle=excluded.handle,handle_key=excluded.handle_key,active=1,proof=NULL,proof_expires_at=NULL WHERE edge_platform_accounts.verified_at IS NULL`).bind(user,p,handle,key).run();
    return accountView(db,user,now,env);
  }
  if(a?.verified_at!==null&&a?.verified_at!==undefined&&a.handle_key!==key)return notice("Account already claimed","For verified reward integrity, a previously verified coding handle cannot be replaced in this staging release.",warning);
  if(a?.handle_key===key&&verified(a,now))return accountView(db,user,now,env);
  if(a?.handle_key===key&&a.proof&&a.proof_expires_at>now)return proofCard(a);
  const proof="TARS-"+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,"0")).join("");
  await db.prepare(`INSERT INTO edge_platform_accounts(user_id,platform,handle,handle_key,proof,proof_expires_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(user_id,platform) DO UPDATE SET handle=excluded.handle,handle_key=excluded.handle_key,active=0,proof=excluded.proof,proof_expires_at=excluded.proof_expires_at
    WHERE (edge_platform_accounts.verified_at IS NULL OR edge_platform_accounts.handle_key=excluded.handle_key)
      AND (edge_platform_accounts.proof IS NULL OR edge_platform_accounts.proof_expires_at<=? OR edge_platform_accounts.handle_key<>excluded.handle_key)`)
    .bind(user,p,handle,key,proof,now+PROOF_TTL,now).run();
  const fresh=await account(db,user,p);
  return fresh?.handle_key===key&&fresh.proof?proofCard(fresh):notice("Link changed","Open your accounts and try again.",warning);
}
async function verify(db,user,request,now){
  const a=await account(db,user,"codeforces");
  if(!a?.proof||a.proof_expires_at<=now)return notice("Ownership check needed","Connect or renew Codeforces to generate a new code.",warning,[button("Connect","form:linkcf",1)]);
  if(!await gate(db,now))return notice("Please retry","Codeforces requests are rate limited. Wait a few seconds.",warning);
  let profiles;try{profiles=await cf(request,"user.info",{handles:a.handle,checkHistoricHandles:"false",lang:"en"});}catch{return notice("Codeforces unavailable","The public API could not be reached or rejected the request. No account was verified.",warning,[button("Retry verification","cfverify",1)]);}
  if(profiles.length!==1||typeof profiles[0]?.handle!=="string"||profiles[0].handle.toLowerCase()!==a.handle_key||(profiles[0]?.organization!==a.proof&&profiles[0]?.firstName!==a.proof))return notice("Code not found","Save the exact verification code in the public Organization or first name field and try again.",warning,[button("Retry verification","cfverify",1)]);
  const r=await db.prepare(`UPDATE OR IGNORE edge_platform_accounts SET active=1,verified_at=?,proof=NULL,proof_expires_at=NULL
    WHERE user_id=? AND platform='codeforces' AND handle_key=? AND proof=? AND proof_expires_at>?`).bind(now,user,a.handle_key,a.proof,now).run();
  if(!r.meta.changes)return notice("Verification not saved","The link changed or that account has already been claimed.",warning);
  return notice("Ownership verified","Codeforces is connected. Restore the profile field you changed. Sync your recent submissions to collect verified rewards.",green,[button("Sync recent","cfsync",3)]);
}
async function verifyLeetCode(db,user,env,request,now){
  const a=await account(db,user,"leetcode");
  if(!a?.proof||a.proof_expires_at<=now)return notice("Ownership check needed","Connect or renew LeetCode to generate a new code.",warning,[button("Connect","form:linklc",1)]);
  if(!await lcGate(db,now))return notice("Please retry","Wait at least 35 seconds between provider requests.",warning);
  let profile;try{profile=await lcProfile(leetcodeApiBase(env),request,a.handle);}catch{return notice("LeetCode service unavailable","The configured provider could not return a valid profile. No account was verified.",warning,[button("Retry verification","lcverify",1)]);}
  if(profile.username.toLowerCase()!==a.handle_key||profile.about!==a.proof)return notice("Code not found","Save the exact code in About Me. Cached profiles may take up to five minutes to refresh.",warning,[button("Retry verification","lcverify",1)]);
  const r=await db.prepare(`UPDATE OR IGNORE edge_platform_accounts SET active=1,verified_at=?,proof=NULL,proof_expires_at=NULL
    WHERE user_id=? AND platform='leetcode' AND handle_key=? AND proof=? AND proof_expires_at>?`).bind(now,user,a.handle_key,a.proof,now).run();
  if(!r.meta.changes)return notice("Verification not saved","The link changed or that account has already been claimed.",warning);
  return notice("Ownership verified","Restore your About Me field. Sync recent accepted problems for personal progress (not verified competition XP).",green,[button("Sync recent","lcsync",3)]);
}
// Only final accepted individual submissions from the confirmed handle qualify.
// Use the official problem identity and rating, not user-selected sheet metadata.
export function acceptedRecords(submissions,handle,now){
  const records=new Map();
  for(const s of submissions.slice(0,100)){
    const p=s?.problem, members=s?.author?.members;
    if(s?.verdict!=="OK"||!/^TESTS\d*$/.test(s?.testset??"")||!Array.isArray(members)||members.length!==1||typeof members[0]?.handle!=="string"||members[0].handle.toLowerCase()!==handle||!Number.isInteger(p?.contestId)||p.contestId<1||p.contestId>=100000||typeof p.index!=="string"||!Number.isInteger(s.creationTimeSeconds)||s.creationTimeSeconds<=0||s.creationTimeSeconds*1000>now)continue;
    try{
      const id=problemIdentity(`https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`);
      const record={key:id.key,url:id.url,at:s.creationTimeSeconds*1000,xp:verifiedXp(p.rating)};
      if(!records.has(id.key)||records.get(id.key).at>record.at)records.set(id.key,record);
    }catch{}
  }
  return [...records.values()];
}
export async function syncCodeforces(db,user,request,now,{page=1,automatic=false}={}){
  const a=await account(db,user,"codeforces");
  if(!verified(a,now))return {status:"unverified"};
  if(!Number.isInteger(page)||page<1||page>100)return {status:"invalid"};
  const delay=automatic?DAY:MANUAL_GAP;
  if(a.last_sync_attempt!==null&&now-a.last_sync_attempt<delay)return {status:"cooldown"};
  if(!await gate(db,now))return {status:"cooldown"};
  const claimed=await db.prepare(`UPDATE edge_platform_accounts SET last_sync_attempt=? WHERE user_id=? AND platform='codeforces' AND active=1 AND verified_at=? AND handle_key=? AND (last_sync_attempt IS NULL OR last_sync_attempt<=?)`).bind(now,user,a.verified_at,a.handle_key,now-delay).run();
  if(!claimed.meta.changes)return {status:"cooldown"};
  let submissions;try{submissions=await cf(request,"user.status",{handle:a.handle,from:String((page-1)*100+1),count:"100",lang:"en"});}catch{return {status:"failed"};}
  const records=acceptedRecords(submissions,a.handle_key,now);
  // One set-based atomic upsert. A concurrent disconnect/renewal blocks writes.
  // Existing self-reported rows upgrade exactly once; their original log dates stay.
  const r=await db.prepare(`INSERT INTO edge_problem_solves(user_id,problem_key,platform,url,solved_at,verified,verified_xp,verified_solved_at,verified_recorded_at)
    SELECT ?,json_extract(j.value,'$.key'),'codeforces',json_extract(j.value,'$.url'),json_extract(j.value,'$.at'),1,json_extract(j.value,'$.xp'),json_extract(j.value,'$.at'),?
    FROM json_each(?) j WHERE EXISTS(SELECT 1 FROM edge_platform_accounts WHERE user_id=? AND platform='codeforces' AND active=1 AND verified_at=? AND handle_key=? AND last_sync_attempt=?)
    ON CONFLICT(user_id,problem_key) DO UPDATE SET verified=1,verified_xp=excluded.verified_xp,verified_solved_at=excluded.verified_solved_at,verified_recorded_at=excluded.verified_recorded_at
    WHERE edge_problem_solves.verified=0`).bind(user,now,JSON.stringify(records),user,a.verified_at,a.handle_key,now).run();
  const saved=await db.prepare("UPDATE edge_platform_accounts SET last_sync=? WHERE user_id=? AND platform='codeforces' AND active=1 AND verified_at=? AND handle_key=? AND last_sync_attempt=?").bind(now,user,a.verified_at,a.handle_key,now).run();
  if(!saved.meta.changes)return {status:"unverified"};
  return {status:"ok",accepted:records.length,changed:r.meta.changes,scanned:Math.min(submissions.length,100),page};
}
export async function logSolve(i,env,user,now){
  let p;try{p=problemIdentity(opt(i,"url"));}catch{return notice("Unsupported problem URL","Use a direct HTTPS problem link from LeetCode, Codeforces, CSES, AtCoder, GeeksforGeeks or TakeUforward.",warning);}
  const result=await env.DB.prepare("INSERT OR IGNORE INTO edge_problem_solves(user_id,problem_key,platform,url,solved_at) VALUES(?,?,?,?,?)").bind(user,p.key,p.platform,p.url,now).run();
  return notice(result.meta.changes?"Problem logged":"Already logged",`**${clean(p.title)}**\n${result.meta.changes?"**+5 personal XP** · Self-reported":"No duplicate XP awarded."}\n-# Verified rewards replace manual XP when supported.`,green,[linkButton("Open problem",p.url),button("Log another","form:logsolve",1)]);
}
export async function dispatchPlatform(i,env,user,request,now){
  const db=env.DB,action=opt(i,"action"),p=opt(i,"platform")??"codeforces";
  if(action==="list")return accountView(db,user,now,env);
  if(!allowed(p))return notice("Choose a platform","Codeforces or LeetCode.",warning);
  if(action==="link")return link(db,user,p,opt(i,"handle"),now,env);
  if(action==="unlink"){
    await db.prepare("UPDATE edge_platform_accounts SET active=0,proof=NULL,proof_expires_at=NULL WHERE user_id=? AND platform=?").bind(user,p).run();
    return notice("Disconnected","Sync is disabled. Your existing solve records and rewards are retained.",color);
  }
  if(p==="leetcode"){
    if(!leetcodeApiBase(env))return notice("Manual tracking only","An approved LeetCode sync service has not been configured. Log direct problem links instead.",warning,[button("Log problem","form:logsolve",1)]);
    if(action==="verify")return verifyLeetCode(db,user,env,request,now);
    if(action==="sync"){
      const result=await syncLeetCode(db,user,env,request,now);
      if(result.status==="ok")return notice("LeetCode sync complete",`**${result.accepted}** distinct recent accepted problems · **${result.changed}** new or source-marked.\n-# Up to 20 recent submissions. Personal XP and sheet progress only; no duplicate or competitive XP.`,green);
      return notice("Sync not completed",({unverified:"Verify or renew ownership first.",cooldown:"Wait five minutes between syncs, or 35 seconds after verification.",failed:"The configured service did not return valid submissions. No progress changed."})[result.status]??"Try again later.",warning);
    }
    return notice("Unknown action","Open your coding accounts.",warning);
  }
  if(action==="verify")return verify(db,user,request,now);
  if(action==="sync"){
    const result=await syncCodeforces(db,user,request,now,{page:opt(i,"page")??1});
    if(result.status==="ok")return notice("Sync complete",`Scanned **${result.scanned}** submissions (page ${result.page}).\n**${result.accepted}** distinct final accepted problems · **${result.changed}** newly verified or upgraded.\n-# Duplicate solves do not award extra XP. For older history, use /edge-platform action:sync page:2–100.`,green);
    const messages={unverified:"Verify or renew ownership first.",invalid:"Choose a history page from 1 to 100.",cooldown:"Please wait two minutes between syncs (or a few seconds after verification).",failed:"Codeforces public API was unavailable. No rewards were changed. Retry after two minutes."};
    return notice("Sync not completed",messages[result.status]??"Try again later.",warning);
  }
  return notice("Unknown action","Open your coding accounts.",warning);
}
