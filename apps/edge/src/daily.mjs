// Recurring daily DMs are opt-in and use the existing minute Cron Trigger.
import {getProfile} from "./profile.mjs";
const opt=(i,n)=>i.data?.options?.find(o=>o.name===n)?.value;
const modes=["learning","revision","both"];
export const dailyCommand={name:"edge-daily",description:"Manage timezone-aware daily learning and revision reminders",options:[
  {name:"action",description:"Set, disable or inspect your daily reminder",type:3,required:true,choices:["set","disable","status"].map(value=>({name:value,value}))},
  {name:"hour",description:"Local hour (24-hour clock, default 19)",type:4,min_value:0,max_value:23},
  {name:"minute",description:"Local minute (default 0)",type:4,min_value:0,max_value:59},
  {name:"timezone",description:"IANA timezone; defaults to your profile",type:3,min_length:1,max_length:64},
  {name:"mode",description:"Learning, revision, or both (default both)",type:3,choices:modes.map(value=>({name:value,value}))}
]};
const preference=(db,user)=>db.prepare("SELECT * FROM edge_daily_preferences WHERE user_id=?").bind(user).first();
function validTimezone(zone){
  if(typeof zone!=="string"||zone.length>64||!/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone))return false;
  try{new Intl.DateTimeFormat("en",{timeZone:zone});return true;}catch{return false;}
}
export function localClock(now,zone){
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return {day:`${p.year}-${p.month}-${p.day}`,minute:Number(p.hour)*60+Number(p.minute)};
}
export async function manageDaily(i,env,user){
  const db=env.DB,a=opt(i,"action"),current=await preference(db,user);
  if(a==="status"){
    const latest=await db.prepare("SELECT local_day,status FROM edge_daily_deliveries WHERE user_id=? ORDER BY created_at DESC LIMIT 1").bind(user).first();
    return current?`Daily reminder: ${current.enabled?"enabled":"disabled"}; ${String(current.hour).padStart(2,"0")}:${String(current.minute).padStart(2,"0")} ${current.timezone}; mode: ${current.mode}. Latest delivery: ${latest?`${latest.local_day} (${latest.status})`:"none"}.`:"Daily reminders are off. Use /edge-daily action:set to opt in.";
  }
  const id=i.id.padStart(20,"0");
  if(a==="disable"){
    await db.prepare(`INSERT INTO edge_daily_preferences(user_id,enabled,last_interaction) VALUES(?,0,?)
      ON CONFLICT(user_id) DO UPDATE SET enabled=0,last_interaction=excluded.last_interaction WHERE excluded.last_interaction>edge_daily_preferences.last_interaction`).bind(user,id).run();
    return "Daily reminders disabled (an in-flight delivery may still finish).";
  }
  if(a!=="set")return "Choose a reminder action.";
  const profile=await getProfile(db,user);
  const hour=opt(i,"hour")??current?.hour??19,minute=opt(i,"minute")??current?.minute??0;
  const timezone=opt(i,"timezone")??current?.timezone??profile?.timezone??"UTC",mode=opt(i,"mode")??current?.mode??"both";
  if(!Number.isInteger(hour)||hour<0||hour>23||!Number.isInteger(minute)||minute<0||minute>59||!validTimezone(timezone)||!modes.includes(mode))return "Enter a valid local time, mode and IANA timezone.";
  const result=await db.prepare(`INSERT INTO edge_daily_preferences(user_id,enabled,hour,minute,timezone,mode,last_interaction) VALUES(?,1,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET enabled=1,hour=excluded.hour,minute=excluded.minute,timezone=excluded.timezone,mode=excluded.mode,last_interaction=excluded.last_interaction
    WHERE excluded.last_interaction>edge_daily_preferences.last_interaction`).bind(user,hour,minute,timezone,mode,id).run();
  return result.meta.changes?`Daily DMs enabled at ${String(hour).padStart(2,"0")}:${String(minute).padStart(2,"0")} ${timezone} (${mode}). Use action:disable to stop.`:"Request already processed.";
}
export async function dailyTick(db,user,send,now){
  const p=await preference(db,user);
  if(!p?.enabled)return;
  const local=localClock(now,p.timezone),target=p.hour*60+p.minute;
  // A bounded catch-up window prevents sending stale notifications late at night.
  if(local.minute<target||local.minute>=target+60)return;
  const existing=await db.prepare("SELECT status FROM edge_daily_deliveries WHERE user_id=? AND local_day=?").bind(user,local.day).first();
  if(existing){
    if(existing.status==="claimed")await db.prepare("UPDATE edge_daily_deliveries SET status='failed' WHERE user_id=? AND local_day=? AND status='claimed' AND created_at<?").bind(user,local.day,now-15*60_000).run();
    return;
  }
  const due=await db.prepare("SELECT COUNT(*) AS n FROM edge_revision_cards WHERE user_id=? AND active=1 AND due_at<=?").bind(user,now).first();
  const lines=[];
  if(p.mode!=="revision"){
    const plan=await db.prepare("SELECT weeks,completed_mask FROM edge_roadmaps WHERE user_id=?").bind(user).first();
    const outstanding=plan?Array.from({length:plan.weeks},(_,i)=>((plan.completed_mask>>i)&1)===0).filter(Boolean).length:0;
    lines.push(outstanding?`Learning: ${outstanding} roadmap milestone(s) remaining. Use /edge-roadmap action:view.`:"Learning: take time for a coding exercise with /edge-practice.");
  }
  if(p.mode!=="learning"&&due.n>0)lines.push(`Revision: ${due.n} card(s) due. Use /edge-revision action:due.`);
  if(!lines.length)return;
  // Claim once per local day, only if the schedule has not changed.
  const claim=await db.prepare(`INSERT OR IGNORE INTO edge_daily_deliveries(user_id,local_day,status,created_at)
    SELECT ?,?,'claimed',? WHERE EXISTS(SELECT 1 FROM edge_daily_preferences WHERE user_id=? AND enabled=1 AND last_interaction=?)`)
    .bind(user,local.day,now,user,p.last_interaction).run();
  if(!claim.meta.changes)return;
  let status="sent";
  try{await send(user,["TARS — Daily learning reminder",...lines,"Disable with /edge-daily action:disable."].join("\n"));}catch{status="failed";}
  await db.prepare("UPDATE edge_daily_deliveries SET status=? WHERE user_id=? AND local_day=? AND status='claimed'").bind(status,user,local.day).run();
}
