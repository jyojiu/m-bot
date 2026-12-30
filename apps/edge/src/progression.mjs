import {button,row,container,textDisplay,section,separator,v2,meter} from "./discord-v2.mjs";
const DAY=86400000;
const gold=0xEAB308,blue=0x5865F2,green=0x14B8A6,muted=0x64748B;
export const rankFor=xp=>{
  const level=Math.floor(xp/100)+1;
  return {level,rank:level>=50?"Architect":level>=25?"Expert":level>=10?"Specialist":level>=5?"Builder":"Explorer",within:xp%100};
};
// Manual difficulty labels are not trusted for verified rewards. A manual solve
// always gives 5 personal XP; official ratings determine the upgraded reward.
export const verifiedXp=rating=>Number.isInteger(rating)&&rating>=1900?50:Number.isInteger(rating)&&rating>=1300?25:10;
export async function progressionStats(db,user,now){
  const today=Math.floor(now/DAY);
  const monday=today-((today+3)%7);
  const totals=await db.prepare(`SELECT COUNT(*) AS total,
    COALESCE(SUM(verified),0) AS verified,
    COALESCE(SUM(CASE WHEN verified=1 THEN verified_xp ELSE 5 END),0) AS xp,
    COALESCE(SUM(verified_xp),0) AS verified_xp,
    COALESCE(SUM(solved_at>=? AND solved_at<?),0) AS week,
    COALESCE(SUM(solved_at>=? AND solved_at<?),0) AS today
    FROM edge_problem_solves WHERE user_id=?`).bind(monday*DAY,(today+1)*DAY,today*DAY,(today+1)*DAY,user).first();
  // Consecutive UTC days form islands. Inactive streaks remain in best streak.
  const streak=await db.prepare(`WITH days AS (
    SELECT DISTINCT CAST(solved_at/86400000 AS INTEGER) AS d FROM edge_problem_solves
    WHERE user_id=? AND solved_at>=0 AND solved_at<?
  ), islands AS (SELECT d,d-ROW_NUMBER() OVER(ORDER BY d) AS grp FROM days),
  runs AS (SELECT MAX(d) AS last_day,COUNT(*) AS n FROM islands GROUP BY grp)
  SELECT COALESCE(MAX(n),0) AS best,COALESCE(MAX(CASE WHEN last_day>=? THEN n ELSE 0 END),0) AS current FROM runs`)
    .bind(user,(today+1)*DAY,today-1).first();
  const {results:days}=await db.prepare(`SELECT CAST(solved_at/86400000 AS INTEGER) AS day,COUNT(*) AS n FROM edge_problem_solves WHERE user_id=? AND solved_at>=? AND solved_at<? GROUP BY day`)
    .bind(user,(today-6)*DAY,(today+1)*DAY).all();
  const activity=Array.from({length:7},(_,i)=>{const day=today-6+i;return {day,n:days.find(d=>d.day===day)?.n??0};});
  const {results:platforms}=await db.prepare("SELECT platform,COUNT(*) AS total,SUM(verified) AS verified FROM edge_problem_solves WHERE user_id=? GROUP BY platform ORDER BY platform").bind(user).all();
  return {...totals,...streak,...rankFor(totals.xp),activity,platforms};
}
const badges=[
  {name:"First Steps",icon:"🌱",desc:"Log your first problem",target:1,key:"total"},
  {name:"Problem Solver",icon:"🧩",desc:"Log 10 unique problems",target:10,key:"total"},
  {name:"Code Marathon",icon:"🏅",desc:"Log 50 unique problems",target:50,key:"total"},
  {name:"Verified Developer",icon:"🛡️",desc:"Verify your first solve",target:1,key:"verified"},
  {name:"Competitive Coder",icon:"⚔️",desc:"Verify 10 unique solves",target:10,key:"verified"},
  {name:"On a Roll",icon:"🔥",desc:"Reach a 3-day streak",target:3,key:"best"},
  {name:"Consistency Champion",icon:"🏆",desc:"Reach a 7-day streak",target:7,key:"best"},
  {name:"Rising Builder",icon:"⚡",desc:"Earn 400 personal XP",target:400,key:"xp"}
];
export const badgeProgress=stats=>badges.map(b=>({...b,value:Math.min(b.target,stats[b.key]),earned:stats[b.key]>=b.target}));
export const progressionCommand={name:"edge-rank",description:"View personal XP, levels, streaks and achievement badges",options:[{name:"view",description:"Choose your progression view",type:3,choices:[{name:"Dashboard",value:"dashboard"},{name:"Achievements",value:"badges"}]}]};
export async function progressionView(i,env,user,now){
  const stats=await progressionStats(env.DB,user,now);
  const earned=badgeProgress(stats);
  const nav=row(button("My rank","rank",1),button("Achievements","badges"),button("Accounts","platforms"),button("Home","home"));
  if(i.data?.options?.find(o=>o.name==="view")?.value==="badges"){
    return v2(container(gold,textDisplay(`## 🏆 Achievement collection\n**${earned.filter(b=>b.earned).length}/${earned.length}** unlocked`),separator(),
      ...earned.map(b=>textDisplay(`${b.earned?b.icon:"🔒"} **${b.name}**\n-# ${b.desc} · ${b.earned?"Unlocked":b.value+"/"+b.target}`))),
      container(muted,nav));
  }
  const activity=stats.activity.map(d=>`${new Date(d.day*DAY).toISOString().slice(5)}  ${d.n?"🟩":"⬛"}  ${d.n}`).join("\n");
  return v2(container(gold,textDisplay(`# ⚡ Level ${stats.level} · ${stats.rank}\n**${stats.xp} XP** total · **${stats.verified_xp} XP** platform verified\n${meter(stats.within,100)}  ${stats.within}/100 XP to next level`),
    separator(),textDisplay(`**${stats.total}** unique solves　·　**${stats.verified}** verified　·　**${stats.total-stats.verified}** personal-only\n-# Personal XP includes manual logs; verified XP is a separate score.`)),
    container(green,textDisplay(`### 🔥 Consistency\n**${stats.current} day** current streak · **${stats.best} day** best streak\n${stats.today} logged today · ${stats.week} this week`),
    separator(),textDisplay(`**Last 7 days (UTC)**\n${activity}`)),
    container(blue,textDisplay("### Platform breakdown\n"+(stats.platforms.length?stats.platforms.map(p=>`**${p.platform}** · ${p.total} logged, ${p.verified} verified`).join("\n"):"No problems logged yet.")),
      section(`### Achievements\n${earned.filter(b=>b.earned).length}/${earned.length} unlocked`,button("Badge collection","badges",1))),
    container(muted,row(button("Log a problem","form:logsolve",1),button("My sheets","mysheets"),button("Accounts","platforms"),button("Home","home"))));
}
