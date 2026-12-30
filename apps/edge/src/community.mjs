import {button,row,container,textDisplay,section,separator,v2,meter,clean,select} from "./discord-v2.mjs";
const DAY=86400000,brand=0x5865F2,gold=0xEAB308,green=0x14B8A6,muted=0x64748B;
const opt=(i,n)=>i.data?.options?.find(o=>o.name===n)?.value;
const choice=values=>values.map(value=>({name:value,value}));
export const communityCommand={name:"edge-community",description:"Opt-in coding competitions, verified leaderboards and history",options:[
  {name:"action",description:"Community action",type:3,required:true,choices:choice(["dashboard","enroll","leave","join","withdraw","standings","leaderboard","history","results"])},
  {name:"kind",description:"Challenge period",type:3,choices:choice(["daily","weekly"])},
  {name:"scope",description:"Leaderboard visibility",type:3,choices:choice(["server","global"])},
  {name:"alias",description:"Public community display name",type:3,max_length:24},
  {name:"global",description:"Also appear in the global opt-in leaderboard",type:5},
  {name:"challenge",description:"Challenge ID for standings or results",type:3,max_length:64}
]};
const nav=()=>[button("Community","community",1),button("Leaderboard","commboard"),button("History","commhistory"),button("Home","home")];
const notice=(title,body,controls=[])=>{
  // Discord requires component custom IDs to be unique within a message.
  // The primary "Open community" action already uses tars:community.
  const used=new Set(controls.map(c=>c.custom_id).filter(Boolean));
  const remaining=nav().filter(c=>!used.has(c.custom_id));
  return v2(container(brand,textDisplay(`## ${title}\n${body}`),...(controls.length?[separator(),row(...controls)]:[])),...(remaining.length?[container(muted,row(...remaining))]:[]));
};
const membership=(db,guild,user)=>db.prepare("SELECT * FROM edge_community_members WHERE guild_id=? AND user_id=?").bind(guild,user).first();
const time=ms=>`<t:${Math.floor(ms/1000)}:R>`;
const heading=c=>c.kind==="daily"?"Daily sprint":"Weekly marathon";
export function challengeWindow(guild,kind,now){
  const day=Math.floor(now/DAY),start=(kind==="weekly"?day-((day+3)%7):day)*DAY;
  const end=start+(kind==="weekly"?7:1)*DAY;
  return {id:`${guild}:${kind}:${start}`,guild_id:guild,kind,starts_at:start,ends_at:end,settle_at:end+DAY,goal:kind==="weekly"?5:1,finalized_at:null};
}
async function currentChallenge(db,guild,kind,now){
  const c=challengeWindow(guild,kind,now);
  await db.prepare("INSERT OR IGNORE INTO edge_community_challenges(id,guild_id,kind,starts_at,ends_at,settle_at,goal) VALUES(?,?,?,?,?,?,?)").bind(c.id,guild,kind,c.starts_at,c.ends_at,c.settle_at,c.goal).run();
  return c;
}
const challengeById=(db,guild,id)=>db.prepare("SELECT * FROM edge_community_challenges WHERE guild_id=? AND id=?").bind(guild,id).first();
// One unique verified problem per user contributes only if its official accepted
// timestamp falls after joining and before the contest ends, and it was imported
// before the settlement cutoff. Manual XP and historical imports never qualify.
const scoringCTE=`WITH score AS (
  SELECT e.user_id,m.alias,COALESCE(SUM(s.verified_xp),0) AS points,COUNT(s.problem_key) AS solves
  FROM edge_community_entries e
  JOIN edge_community_challenges c ON c.id=e.challenge_id
  JOIN edge_community_members m ON m.guild_id=c.guild_id AND m.user_id=e.user_id AND m.active=1
  LEFT JOIN edge_problem_solves s ON s.user_id=e.user_id AND s.verified=1 AND s.verified_xp IN (10,25,50)
    AND s.verified_solved_at>=e.joined_at AND s.verified_solved_at>=c.starts_at AND s.verified_solved_at<c.ends_at
    AND s.verified_recorded_at IS NOT NULL AND s.verified_recorded_at<c.settle_at
  WHERE c.id=? AND c.guild_id=? AND e.withdrawn_at IS NULL
  GROUP BY e.user_id,m.alias
), ranked AS (
  SELECT *,CASE WHEN points>0 THEN RANK() OVER(ORDER BY points DESC,solves DESC) ELSE NULL END AS place,
  COUNT(CASE WHEN points>0 THEN 1 END) OVER() AS scorers FROM score
)`;
async function scores(db,c){
  const {results}=await db.prepare(scoringCTE+" SELECT * FROM ranked ORDER BY points DESC,solves DESC,alias COLLATE NOCASE LIMIT 20").bind(c.id,c.guild_id).all();
  return results;
}
async function myScore(db,c,user){
  return db.prepare(scoringCTE+" SELECT * FROM ranked WHERE user_id=?").bind(c.id,c.guild_id,user).first();
}
export async function finalizeDue(db,guild,now){
  const {results}=await db.prepare("SELECT * FROM edge_community_challenges WHERE guild_id=? AND finalized_at IS NULL AND settle_at<=? ORDER BY settle_at LIMIT 4").bind(guild,now).all();
  for(const c of results){
    // A batch is atomic. Repeated or concurrent settlement cannot mint duplicate trophies.
    await db.batch([
      db.prepare(scoringCTE+` INSERT OR IGNORE INTO edge_community_results(challenge_id,user_id,points,solves,place,trophy)
      SELECT ?,user_id,points,solves,place,CASE WHEN place=1 AND scorers>=2 THEN 1 ELSE 0 END FROM ranked
      WHERE EXISTS(SELECT 1 FROM edge_community_challenges WHERE id=? AND finalized_at IS NULL AND settle_at<=?)`).bind(c.id,guild,c.id,c.id,now),
      db.prepare("UPDATE edge_community_challenges SET finalized_at=? WHERE id=? AND guild_id=? AND finalized_at IS NULL AND settle_at<=?").bind(now,c.id,guild,now)
    ]);
  }
}
async function enroll(db,guild,user,alias,global,now){
  if(typeof alias!=="string"||!/[A-Za-z0-9]/.test(alias)||!/^[A-Za-z0-9 _-]{1,24}$/.test(alias.trim()))return notice("Choose a community alias","Use 1–24 letters, numbers, spaces, underscores or hyphens.",[button("Set alias","form:commenroll",1)]);
  alias=alias.trim();
  const r=await db.prepare(`INSERT OR IGNORE INTO edge_community_members(guild_id,user_id,alias,alias_key,active,global_visible,enrolled_at) VALUES(?,?,?,?,1,?,?)
    ON CONFLICT(guild_id,user_id) DO UPDATE SET alias=excluded.alias,alias_key=excluded.alias_key,active=1,global_visible=excluded.global_visible
    WHERE NOT EXISTS(SELECT 1 FROM edge_community_members WHERE guild_id=excluded.guild_id AND alias_key=excluded.alias_key AND user_id<>excluded.user_id)`)
    .bind(guild,user,alias,alias.toLowerCase(),global===true?1:0,now).run();
  if(!r.meta.changes)return notice("Alias unavailable","Choose a different community display name.",[button("Set alias","form:commenroll",1)]);
  return notice("Community profile ready",`Welcome, **${clean(alias)}**. Your verified XP is visible to opted-in server members${global===true?" and on the global board":""}. Your AI history, API keys and private learning profile are not shared.`,[button("Open community","community",1)]);
}
async function dashboard(db,guild,user,now){
  const [m,d,w,trophies]=await Promise.all([
    membership(db,guild,user),currentChallenge(db,guild,"daily",now),currentChallenge(db,guild,"weekly",now),
    db.prepare(`SELECT COUNT(*) AS n FROM edge_community_results r JOIN edge_community_challenges c ON c.id=r.challenge_id WHERE r.user_id=? AND c.guild_id=? AND r.trophy=1`).bind(user,guild).first()
  ]);
  if(!m?.active)return v2(container(brand,textDisplay("## 🏟️ TARS coding arena\nJoin the community to compete in verified Codeforces challenges and unlock competition trophies."),separator(),textDisplay("**Your choice, your privacy**\nOnly your chosen alias and verified competition statistics appear on boards. Server participation is opt-in; the global board is separately optional."),row(button("Join community","form:commenroll",1),button("Home","home"))));
  const card=async c=>{
    const entry=await db.prepare("SELECT * FROM edge_community_entries WHERE challenge_id=? AND user_id=?").bind(c.id,user).first();
    const score=entry&&!entry.withdrawn_at?await myScore(db,c,user):null;
    return container(c.kind==="daily"?green:gold,textDisplay(`### ${c.kind==="daily"?"⚡":"🏆"} ${heading(c)}\n**${c.goal}** verified solves goal · Ends ${time(c.ends_at)}\n${entry?.withdrawn_at?"Withdrawn":entry?`${meter(score?.solves??0,c.goal)} ${score?.solves??0}/${c.goal} · **${score?.points??0} XP**`:"Not joined yet"}`),
      row(button(entry?"Joined":"Join challenge","commjoin:"+c.id,1,!!entry),button("Standings","commstand:"+c.id),...(entry&&!entry.withdrawn_at?[button("Withdraw","commwithdraw:"+c.id,4)]:[])));
  };
  return v2(container(brand,textDisplay(`## 🏟️ TARS coding arena\n**${clean(m.alias)}** · ${trophies.n} competition trophies\n-# Server ranking enabled · Global ranking ${m.global_visible?"enabled":"off"}`),
    row(button("Server ranks","commboard",1),button("Global ranks","commglobal"),button("Edit profile","form:commenroll"))),
    await card(d),await card(w),
    container(muted,textDisplay("-# Verified solves after joining count automatically. UTC windows · 24-hour sync grace · no manual XP."),
      row(button("History","commhistory"),button("Leave community","commleave",4),button("Home","home"))));
}
async function leaderboard(db,guild,user,global=false){
  const self=await membership(db,guild,user);
  if(!self?.active||(global&&!self.global_visible))return notice("Opt in to view this board",global?"Enable global visibility in your community profile first.":"Join the community first.",[button("Community profile","form:commenroll",1)]);
  const {results}=await db.prepare(`WITH visible AS (
    SELECT user_id,MIN(alias) AS alias FROM edge_community_members WHERE active=1 AND ((?=1 AND global_visible=1) OR (?=0 AND guild_id=?)) GROUP BY user_id
  ), total AS (
    SELECT v.user_id,v.alias,COALESCE(SUM(s.verified_xp),0) AS points,COUNT(s.problem_key) AS solves
    FROM visible v LEFT JOIN edge_problem_solves s ON s.user_id=v.user_id AND s.verified=1 AND s.verified_xp IN (10,25,50)
    GROUP BY v.user_id,v.alias
  ), ranked AS (SELECT *,RANK() OVER(ORDER BY points DESC,solves DESC) AS place FROM total)
  SELECT * FROM ranked ORDER BY points DESC,solves DESC,alias COLLATE NOCASE LIMIT 20`).bind(global?1:0,global?1:0,guild).all();
  return v2(container(gold,textDisplay(`## 🏆 ${global?"Global":"Server"} leaderboard\nLifetime platform-verified XP · up to 20 members`),separator(),
    textDisplay(results.length?results.map(r=>`${r.place===1?"🥇":r.place===2?"🥈":r.place===3?"🥉":"#"+r.place} **${clean(r.alias)}**${r.user_id===user?" · You":""} — **${r.points} XP** · ${r.solves} verified`).join("\n"):"No opted-in members yet.")),
    container(muted,row(button("Server","commboard",global?2:1),button("Global","commglobal",global?1:2),button("Community","community"),button("Home","home"))));
}
async function standings(db,c,user,now){
  if(!c)return notice("Challenge unavailable","Choose an active or past challenge.");
  const finalized=c.finalized_at!=null;
  let results;
  if(finalized){
    ({results}=await db.prepare(`SELECT r.*,CASE WHEN m.active=1 THEN m.alias ELSE 'Former member' END AS alias FROM edge_community_results r
      LEFT JOIN edge_community_members m ON m.guild_id=? AND m.user_id=r.user_id WHERE r.challenge_id=? ORDER BY r.points DESC,r.solves DESC,alias LIMIT 20`).bind(c.guild_id,c.id).all());
  }else results=await scores(db,c);
  const mine=finalized?await db.prepare("SELECT * FROM edge_community_results WHERE challenge_id=? AND user_id=?").bind(c.id,user).first():await myScore(db,c,user);
  const status=finalized?"Final results":now>=c.ends_at?`Sync grace until ${time(c.settle_at)}`:`Ends ${time(c.ends_at)}`;
  return v2(container(gold,textDisplay(`## ${heading(c)} · ${status}\n${new Date(c.starts_at).toISOString().slice(0,10)} · Verified XP earned after joining`),separator(),
    textDisplay(results.length?results.map(r=>`${r.trophy?"🏆":r.place?"#"+r.place:"—"} **${clean(r.alias)}**${r.user_id===user?" · You":""} — ${r.points} XP · ${r.solves} solves`).join("\n"):"No eligible participants yet."),
    textDisplay(mine?`**Your result:** ${mine.points} XP · ${mine.solves}/${c.goal} solves${mine.place?" · Place "+mine.place:""}`:"You have not entered this challenge.")),
    container(muted,row(...nav())));
}
async function history(db,guild,user){
  const {results}=await db.prepare(`SELECT c.*,r.points,r.solves,r.place,r.trophy FROM edge_community_challenges c
    LEFT JOIN edge_community_results r ON r.challenge_id=c.id AND r.user_id=? WHERE c.guild_id=? AND c.finalized_at IS NOT NULL ORDER BY c.ends_at DESC,c.kind LIMIT 10`).bind(user,guild).all();
  return v2(container(brand,textDisplay("## Competition history\nRecent settled challenges and your results."),
    ...(results.length?[separator(),textDisplay(results.map(c=>`**${heading(c)} · ${new Date(c.starts_at).toISOString().slice(0,10)}**\n-# ${c.points===null?"Not entered":`${c.points} XP · ${c.solves} solves${c.place?" · #"+c.place:""}${c.trophy?" · 🏆 Trophy":""}`}`).join("\n\n")),
    select("commresults","Open final standings",results.map(c=>({label:`${heading(c)} · ${new Date(c.starts_at).toISOString().slice(0,10)}`,value:c.id})) )]:[textDisplay("No settled competitions yet. Results lock after the 24-hour synchronization grace period.")])),
    container(muted,row(...nav())));
}
export async function dispatchCommunity(i,env,user,now){
  const db=env.DB,guild=i.guild_id,action=opt(i,"action")??"dashboard",kind=opt(i,"kind")??"daily",id=opt(i,"challenge");
  if(!/^\d{17,20}$/.test(guild))return notice("Server required","Open TARS in your configured Discord server.");
  if(action==="enroll")return enroll(db,guild,user,opt(i,"alias"),opt(i,"global"),now);
  if(action==="leave"){
    await db.batch([
      db.prepare("UPDATE edge_community_members SET active=0,global_visible=0 WHERE guild_id=? AND user_id=?").bind(guild,user),
      db.prepare(`UPDATE edge_community_entries SET withdrawn_at=? WHERE user_id=? AND withdrawn_at IS NULL AND challenge_id IN
        (SELECT id FROM edge_community_challenges WHERE guild_id=? AND finalized_at IS NULL)`).bind(now,user,guild)
    ]);
    return notice("Community visibility disabled","You are hidden from boards and withdrawn from unfinalized challenges. Final scores remain anonymized to other members; your personal learning data is unchanged.");
  }
  await finalizeDue(db,guild,now);
  if(action==="dashboard")return dashboard(db,guild,user,now);
  const m=await membership(db,guild,user);
  if(!m?.active)return notice("Join the community","Opt in to see competition rankings and participate.",[button("Join community","form:commenroll",1)]);
  if(action==="leaderboard")return leaderboard(db,guild,user,opt(i,"scope")==="global");
  if(action==="history")return history(db,guild,user);
  if(!["daily","weekly"].includes(kind))return notice("Invalid challenge","Choose daily or weekly.");
  const c=id?await challengeById(db,guild,id):action==="results"?null:await currentChallenge(db,guild,kind,now);
  if(!c)return notice("Challenge unavailable","This challenge does not belong to your server.");
  if(action==="standings"||action==="results")return standings(db,c,user,now);
  if(action==="join"){
    if(now<c.starts_at||now>=c.ends_at)return notice("Challenge closed","Join the next active challenge instead.");
    const account=await db.prepare("SELECT 1 AS n FROM edge_platform_accounts WHERE user_id=? AND platform='codeforces' AND active=1 AND verified_at IS NOT NULL AND verified_at>?").bind(user,now-30*DAY).first();
    if(!account)return notice("Verify your Codeforces account first","Only platform-verified solves count toward a competition.",[button("Coding accounts","platforms",1)]);
    await db.prepare(`INSERT OR IGNORE INTO edge_community_entries(challenge_id,user_id,joined_at)
      SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM edge_community_members WHERE guild_id=? AND user_id=? AND active=1)
      AND EXISTS(SELECT 1 FROM edge_community_challenges WHERE id=? AND guild_id=? AND starts_at<=? AND ends_at>?)`).bind(c.id,user,now,guild,user,c.id,guild,now,now).run();
    const entry=await db.prepare("SELECT * FROM edge_community_entries WHERE challenge_id=? AND user_id=?").bind(c.id,user).first();
    if(!entry||entry.withdrawn_at!==null)return notice("Entry unavailable","A withdrawn challenge cannot be rejoined. Join the next period.");
    return notice("Challenge joined",`**${heading(c)}** · Goal: ${c.goal} distinct verified solves. Only submissions accepted after joining and before the deadline count. Sync before the grace period ends.`,[button("Standings","commstand:"+c.id,1),button("Sync Codeforces","cfsync")]);
  }
  if(action==="withdraw"){
    await db.prepare(`UPDATE edge_community_entries SET withdrawn_at=? WHERE user_id=? AND challenge_id=? AND withdrawn_at IS NULL AND EXISTS(SELECT 1 FROM edge_community_challenges WHERE id=? AND guild_id=? AND finalized_at IS NULL AND ends_at>?)`).bind(now,user,c.id,c.id,guild,now).run();
    return dashboard(db,guild,user,now);
  }
  return notice("Unknown community action","Open the community dashboard.");
}
