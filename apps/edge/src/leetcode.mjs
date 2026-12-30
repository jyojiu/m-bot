import {problemIdentity} from "./sheets.mjs";
const DAY=86400000, VALIDITY=30*DAY, MANUAL_GAP=300000, LIMIT=20;
// Only an operator-provided, authorized service is used. No implicit public
// instance, direct LeetCode GraphQL, scraping, or user-controlled API URL.
export function leetcodeApiBase(env={}){
  try{
    const url=new URL(env.LEETCODE_APPROVED_API_BASE_URL);
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash||
      !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url.hostname)||/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname))return null;
    return url.href.replace(/\/+$/,"");
  }catch{return null;}
}
export async function lcGate(db,now){
  const r=await db.prepare("UPDATE edge_lc_api_gate SET next_at=? WHERE id=1 AND next_at<=?").bind(now+35000,now).run();
  return r.meta.changes===1;
}
async function lcRequest(base,request,handle,submissions=false){
  if(!base||! /^[A-Za-z0-9_.-]{1,40}$/.test(handle)||handle==="."||handle==="..")throw Error("Invalid configuration");
  const url=base+"/"+encodeURIComponent(handle)+(submissions?"/acSubmission?limit="+LIMIT:"");
  const response=await request(url,{method:"GET",headers:{Accept:"application/json"},redirect:"manual",signal:AbortSignal.timeout(8000)});
  if(response.redirected||!response.ok)throw Error("Provider unavailable");
  const reader=response.body?.getReader();if(!reader)throw Error("Empty response");
  let text="",size=0;const decoder=new TextDecoder();
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256*1024){await reader.cancel();throw Error("Response too large");}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
  const body=JSON.parse(text);
  if(!body||typeof body!=="object"||body.error||body.errors)throw Error("Provider rejected request");
  return body;
}
export async function lcProfile(base,request,handle){
  const body=await lcRequest(base,request,handle);
  if(typeof body.username!=="string"||typeof body.about!=="string")throw Error("Invalid profile");
  return {username:body.username,about:body.about};
}
export function lcAcceptedRecords(submissions,now){
  const records=new Map();
  for(const s of submissions.slice(0,LIMIT)){
    if(s?.statusDisplay!=="Accepted"||typeof s.titleSlug!=="string"||! /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.titleSlug)||s.titleSlug.length>200)continue;
    const seconds=typeof s.timestamp==="string"&&/^\d+$/.test(s.timestamp)?Number(s.timestamp):s.timestamp;
    if(!Number.isSafeInteger(seconds)||seconds<=0||seconds*1000>now)continue;
    try{
      const id=problemIdentity("https://leetcode.com/problems/"+s.titleSlug+"/");
      const record={key:id.key,url:id.url,at:seconds*1000};
      if(!records.has(id.key)||records.get(id.key).at>record.at)records.set(id.key,record);
    }catch{}
  }
  return [...records.values()];
}
export async function syncLeetCode(db,user,env,request,now,{automatic=false}={}){
  const base=leetcodeApiBase(env);if(!base)return {status:"disabled"};
  const a=await db.prepare("SELECT * FROM edge_platform_accounts WHERE user_id=? AND platform='leetcode'").bind(user).first();
  if(!a||a.active!==1||a.verified_at===null||now-a.verified_at>=VALIDITY)return {status:"unverified"};
  const delay=automatic?DAY:MANUAL_GAP;
  if(a.last_sync_attempt!==null&&now-a.last_sync_attempt<delay)return {status:"cooldown"};
  if(!await lcGate(db,now))return {status:"cooldown"};
  const claimed=await db.prepare("UPDATE edge_platform_accounts SET last_sync_attempt=? WHERE user_id=? AND platform='leetcode' AND active=1 AND verified_at=? AND handle_key=? AND (last_sync_attempt IS NULL OR last_sync_attempt<=?)").bind(now,user,a.verified_at,a.handle_key,now-delay).run();
  if(!claimed.meta.changes)return {status:"cooldown"};
  let records;
  try{
    const body=await lcRequest(base,request,a.handle,true);
    if(!Array.isArray(body.submission)||!Number.isInteger(body.count)||body.count!==body.submission.length||body.submission.length>LIMIT)throw Error("Invalid submissions");
    records=lcAcceptedRecords(body.submission,now);
  }catch{return {status:"failed"};}
  // Preserve existing solve dates and XP. An ownership proof authenticates a
  // profile, not the provider's solve evidence; never set verified or verified_xp.
  const result=await db.prepare(`INSERT INTO edge_problem_solves(user_id,problem_key,platform,url,solved_at,synced_from)
    SELECT ?,json_extract(j.value,'$.key'),'leetcode',json_extract(j.value,'$.url'),json_extract(j.value,'$.at'),'leetcode'
    FROM json_each(?) j WHERE EXISTS(SELECT 1 FROM edge_platform_accounts WHERE user_id=? AND platform='leetcode' AND active=1 AND verified_at=? AND handle_key=? AND last_sync_attempt=?)
    ON CONFLICT(user_id,problem_key) DO UPDATE SET synced_from='leetcode'
    WHERE edge_problem_solves.platform='leetcode' AND edge_problem_solves.verified=0 AND edge_problem_solves.synced_from IS NULL`).bind(user,JSON.stringify(records),user,a.verified_at,a.handle_key,now).run();
  const saved=await db.prepare("UPDATE edge_platform_accounts SET last_sync=? WHERE user_id=? AND platform='leetcode' AND active=1 AND verified_at=? AND handle_key=? AND last_sync_attempt=?").bind(now,user,a.verified_at,a.handle_key,now).run();
  return saved.meta.changes?{status:"ok",accepted:records.length,changed:result.meta.changes}:{status:"unverified"};
}
