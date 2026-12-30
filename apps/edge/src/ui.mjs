import { progressionStats } from "./progression.mjs";
import { v2, container, textDisplay, separator, meter } from "./discord-v2.mjs";
import { allSheetStats } from "./sheets.mjs";
// Native Discord UI. Buttons always route through the same signed user/guild
// authorization and domain commands; display-only payloads have no side effects.
import {getProfile} from "./profile.mjs";
import {aiDailyLimit,aiUsage} from "./store.mjs";
import {setupModal} from "./ai.mjs";

const theme={brand:0x5865F2,learning:0x2D9CDB,revision:0x14B8A6,ai:0x8B5CF6,success:0x22C55E,warning:0xF59E0B,muted:0x64748B};
const button=(label,id,style=2,emoji)=>({type:2,style,label,custom_id:"tars:"+id,...(emoji?{emoji:{name:emoji}}:{})});
const row=(...components)=>({type:1,components});
const homeButton=()=>button("Home","home",2,"🏠");
const field=(name,value,inline=false)=>({name,value:String(value||"—").slice(0,1024),inline});
const bar=(n,total)=>{const filled=total?Math.round(Math.max(0,Math.min(1,n/total))*10):0;return "▰".repeat(filled)+"▱".repeat(10-filled);};
const embed=(title,description,color=theme.brand,fields=[])=>({
  title,description:String(description||" ").slice(0,4096),color,...(fields.length?{fields}:{}),footer:{text:"TARS • Your developer companion"}
});
const payload=(card,components=[])=>({content:"",embeds:[card],components,allowed_mentions:{parse:[]}});
const command=(name,options={})=>({name,options:Object.entries(options).map(([name,value])=>({name,value}))});
const opt=(i,n)=>i.data?.options?.find(o=>o.name===n)?.value;
const isId=s=>/^[0-9]{17,20}$/.test(s);
const isCard=s=>/^[0-9]{17,20}:[0-4]$/.test(s);
const modalField=(id,label,max_length,{required=true,style=1,value,placeholder}={})=>({
  type:18,label,component:{type:4,custom_id:id,style,max_length,required,...(value!==undefined?{value:String(value)}:{}),...(placeholder?{placeholder}:{})}
});
const modal=(id,title,...components)=>({type:9,data:{custom_id:"tars:m:"+id,title,components}});
function form(id,arg){
  switch(id){
    case "commenroll":return modal("commenroll","Join TARS community",modalField("alias","Community display name",24),modalField("global","Global leaderboard? YES or NO",3,{value:"NO"}));
    case "linkcf":return modal("linkcf","Connect Codeforces",modalField("handle","Codeforces username",40));
    case "linklc":return modal("linklc","Connect LeetCode",modalField("handle","LeetCode username",40));
    case "logsolve":return modal("logsolve","Log a solved problem",modalField("url","Direct HTTPS problem URL",500));
    case "sheeturl":return (!arg||isId(arg))?modal("sheeturl"+(arg?":"+arg:""),"Import authorized file URL",...(arg?[]:[modalField("title","Sheet title",100)]),modalField("source","Public GitHub file URL",500),modalField("permission","Type YES if authorized to import",3,{placeholder:"YES"})):null;
    case "sheetcustom":return modal("sheetcustom","Create a coding sheet",modalField("title","Sheet title",100));
    case "sheetimport":return isId(arg)?modal("sheetimport:"+arg,"Import problem links",modalField("links","Direct HTTPS problem links (one per line)",4000,{style:2}),modalField("topic","Topic",50,{required:false}),modalField("difficulty","Difficulty",12,{required:false,placeholder:"easy, medium, hard, unclassified"})):null;
    case "profile": return modal("profile","Your developer profile",
      modalField("level","Experience level",15,{required:false,placeholder:"Beginner, Intermediate, Advanced, Expert"}),
      modalField("languages","Programming languages",120,{required:false,placeholder:"Java, C#, TypeScript"}),
      modalField("interests","Technical interests",120,{required:false,placeholder:"DSA, System Design"}),
      modalField("goals","What do you want to learn?",160,{required:false,style:2}),
      modalField("minutes","Minutes per day",3,{required:false,placeholder:"90"}));
    case "ask":return modal("ask","Ask TARS",modalField("question","Your coding question",500,{style:2}));
    case "roadmap":return modal("roadmap","Create or replace roadmap",
      modalField("goal","Your goal",200,{style:2}),modalField("weeks","Number of weeks (1–8)",1,{required:false,value:"4"}),modalField("minutes","Daily minutes (10–240)",3,{required:false,placeholder:"Uses your profile if empty"}));
    case "practice":return modal("practice","Start / replace exercise",modalField("topic","Practice topic",100),modalField("difficulty","Difficulty",6,{required:false,value:"auto",placeholder:"auto, easy, medium, hard"}));
    case "submit":return isId(arg)?modal("submit:"+arg,"Submit your solution",modalField("solution","Code or explanation (not executed)",1500,{style:2})):null;
    case "cards":return modal("cards","Generate flashcards",modalField("topic","Technical topic",100),modalField("count","Number of cards (1–5)",1,{required:false,value:"3"}));
    case "manual":return modal("manual","Create a flashcard",modalField("topic","Technical topic",100),modalField("question","Question",250,{style:2}),modalField("answer","Answer",600,{style:2}));
    case "daily":return modal("daily","Daily learning reminders",modalField("hour","Local hour (0–23)",2,{value:"19"}),modalField("minute","Minute (0–59)",2,{value:"00"}),modalField("timezone","Timezone",64,{required:false,placeholder:"Asia/Kolkata (or profile timezone)"}),modalField("mode","Mode",8,{value:"both",placeholder:"learning, revision, both"}));
    case "skill":return modal("skill","Track a technical skill",modalField("name","Skill name",40),modalField("level","Experience level",15,{placeholder:"Beginner, Intermediate, Advanced, Expert"}));
    case "aitest":return modal("aitest","Test AI configuration",modalField("name","Saved configuration name",32));
    case "aiselect":return modal("aiselect","Select AI configuration",modalField("name","Saved configuration name",32));
    case "airemove":return modal("airemove","Remove AI configuration",modalField("name","Configuration name to remove",32));
  }
  return null;
}
const fixedRoutes={
  community:command("edge-community",{action:"dashboard"}),commboard:command("edge-community",{action:"leaderboard",scope:"server"}),commglobal:command("edge-community",{action:"leaderboard",scope:"global"}),commhistory:command("edge-community",{action:"history"}),commleave:command("edge-community",{action:"leave"}),
  rank:command("edge-rank"),badges:command("edge-rank",{view:"badges"}),platforms:command("edge-platform",{action:"list"}),
  cfverify:command("edge-platform",{action:"verify",platform:"codeforces"}),cfsync:command("edge-platform",{action:"sync",platform:"codeforces"}),
  lcverify:command("edge-platform",{action:"verify",platform:"leetcode"}),lcsync:command("edge-platform",{action:"sync",platform:"leetcode"}),
  cfunlink:command("edge-platform",{action:"unlink",platform:"codeforces"}),lcunlink:command("edge-platform",{action:"unlink",platform:"leetcode"}),
  sheets:command("edge-sheet",{action:"explore"}),mysheets:command("edge-sheet",{action:"list"}),
  home:command("edge-home"),profile:command("edge-profile"),skills:command("edge-skill",{action:"list"}),
  roadmap:command("edge-roadmap",{action:"view"}),practice:command("edge-practice",{action:"view"}),
  progress:command("edge-progress"),due:command("edge-revision",{action:"due"}),stats:command("edge-revision",{action:"stats"}),
  cards:command("edge-flashcards",{action:"list"}),daily:command("edge-daily",{action:"status"}),
  dailyoff:command("edge-daily",{action:"disable"}),ai:command("edge-ai",{action:"list"}),status:command("edge-status"),
  historyon:command("edge-ai",{action:"history-on"}),historyoff:command("edge-ai",{action:"history-off"}),
  aion:command("edge-ai",{action:"enable"}),aioff:command("edge-ai",{action:"disable"}),
  fallback:command("edge-ai",{action:"fallback"}),clearhistory:command("edge-ai",{action:"history-clear"}),
  hint1:command("edge-practice",{action:"hint",hint:1}),hint2:command("edge-practice",{action:"hint",hint:2}),hint3:command("edge-practice",{action:"hint",hint:3})
};
// Returns a synthetic domain command, or a modal callback. Never evaluate arbitrary IDs.
export function routeButton(i){
  if(i.data?.component_type!==undefined&&![2,3].includes(i.data.component_type))return null;
  const id=i.data?.custom_id;
  if(typeof id!=="string"||!id.startsWith("tars:"))return null;
  const raw=id.slice(5);
  const sheetRoute=(action,opts={})=>({command:command("edge-sheet",{action,...opts})});
  if(i.data?.component_type===3){
    const values=i.data.values;
    if(!Array.isArray(values)||values.length!==1||typeof values[0]!=="string")return null;
    const value=values[0];
    if(raw==="commresults"&&/^\d{17,20}:(daily|weekly):\d{1,13}$/.test(value))return {command:command("edge-community",{action:"results",challenge:value})};
    if(raw==="sheetcatalog"&&/^[a-z0-9-]{1,40}$/.test(value))return sheetRoute("details",{catalog:value});
    if(raw==="sheetopen"&&isId(value))return sheetRoute("view",{id:value});
    const match=raw.match(/^(sheetproblem|sheettopic|sheetpage):([0-9]{17,20})$/);
    if(!match)return null;
    const id=match[2];
    if(match[1]==="sheetproblem"&&/^\d{1,5}$/.test(value)&&Number(value)>0&&Number(value)<=10000)return sheetRoute("problem",{id,position:Number(value)});
    if(match[1]==="sheettopic"&&value.length<=50)return sheetRoute("view",{id,...(value==="*"?{}:{topic:value})});
    if(match[1]==="sheetpage"){try{const [page,topic]=JSON.parse(value);if(Number.isInteger(page)&&page>=1&&page<=100&&typeof topic==="string"&&topic.length<=50)return sheetRoute("view",{id,page,topic});}catch{}}
    return null;
  }
  const community=raw.match(/^(commjoin|commstand|commwithdraw):([0-9]{17,20}:(?:daily|weekly):[0-9]{1,13})$/);
  if(community)return {command:command("edge-community",{action:{commjoin:"join",commstand:"standings",commwithdraw:"withdraw"}[community[1]],challenge:community[2]})};
  const details=raw.match(/^sheetdetails:([a-z0-9-]{1,40})$/);
  if(details)return sheetRoute("details",{catalog:details[1]});
  const follow=raw.match(/^sheetfollow:([a-z0-9-]{1,40})$/);
  if(follow)return sheetRoute("follow",{catalog:follow[1]});
  const sheet=raw.match(/^(sheetview|sheetnext):([0-9]{17,20})$/);
  if(sheet)return sheetRoute(sheet[1]==="sheetview"?"view":"next",{id:sheet[2]});
  const page=raw.match(/^sheetpage:([0-9]{17,20}):(\d{1,3})$/);
  if(page&&Number(page[2])>=1&&Number(page[2])<=100)return sheetRoute("view",{id:page[1],page:Number(page[2])});
  const solve=raw.match(/^sheetsolve:([0-9]{17,20}):(\d{1,5})$/);
  if(solve&&Number(solve[2])>=1&&Number(solve[2])<=10000)return sheetRoute("solve",{id:solve[1],position:Number(solve[2])});
  if(Object.hasOwn(fixedRoutes,raw))return {command:fixedRoutes[raw]};
  if(raw==="setupai")return {modal:setupModal()};
  if(raw.startsWith("form:")){
    const [name,arg,...extra]=raw.slice(5).split(":");
    if(extra.length)return null;
    const m=form(name,arg);return m?{modal:m}:null;
  }
  const complete=raw.match(/^done:([0-9]{17,20}):([1-8])$/);
  if(complete)return {command:command("edge-roadmap",{action:"complete",plan:complete[1],week:Number(complete[2])})};
  const reveal=raw.match(/^reveal:([0-9]{17,20}:[0-4])$/);
  if(reveal)return {command:command("edge-revision",{action:"reveal",card:reveal[1]})};
  const rate=raw.match(/^rate:([0-9]{17,20}:[0-4]):(\d{1,10}):(again|hard|good|easy)$/);
  if(rate&&Number(rate[2])<=2147483647)return {command:command("edge-revision",{action:"rate",card:rate[1],version:Number(rate[2]),rating:rate[3]})};
  return null;
}
export function routeModal(i){
  const id=i.data?.custom_id;if(typeof id!=="string"||!id.startsWith("tars:m:"))return null;
  const f=Object.fromEntries((i.data.components??[]).flatMap(c=>c.component?[c.component]:(c.components??[])).filter(c=>c.type===4&&typeof c.value==="string").map(c=>[c.custom_id,c.value.trim()]));
  const present=(names)=>Object.fromEntries(names.filter(n=>f[n]).map(n=>[n,f[n]]));
  const number=n=>f[n]===undefined||f[n]===""?undefined:/^\d+$/.test(f[n])?Number(f[n]):NaN;
  const withNumber=(options,n)=>number(n)===undefined?options:{...options,[n]:number(n)};
  switch(id.slice(7)){
    case "commenroll":return command("edge-community",{action:"enroll",...present(["alias"]),global:f.global?.toUpperCase()==="YES"});
    case "linkcf":case "linklc":return command("edge-platform",{action:"link",platform:id.endsWith("linkcf")?"codeforces":"leetcode",...present(["handle"])});
    case "logsolve":return command("edge-solve",present(["url"]));
    case "sheetcustom":return command("edge-sheet",{action:"custom",...present(["title"])});
    case "profile": {let options=present(["level","languages","interests","goals"]);if(options.level)options.level=options.level.toUpperCase();return command("edge-start",withNumber(options,"minutes"));}
    case "ask":return command("edge-ask",present(["question"]));
    case "roadmap":return command("edge-roadmap",withNumber(withNumber({action:"create",...present(["goal"])},"weeks"),"minutes"));
    case "practice":return command("edge-practice",{action:"start",...present(["topic","difficulty"]),...(f.difficulty?{difficulty:f.difficulty.toLowerCase()}:{})});
    case "cards":return command("edge-flashcards",withNumber({action:"generate",...present(["topic"])},"count"));
    case "manual":return command("edge-flashcards",{action:"create",...present(["topic","question","answer"])});
    case "daily":return command("edge-daily",withNumber(withNumber({action:"set",...present(["timezone","mode"]),...(f.mode?{mode:f.mode.toLowerCase()}:{})},"hour"),"minute"));
    case "skill":return command("edge-skill",{action:"set",...present(["name"]),level:f.level?.toUpperCase()});
    case "aitest":return command("edge-ai",{action:"test",...present(["name"])});
    case "aiselect":return command("edge-ai",{action:"select",...present(["name"])});
    case "airemove":return command("edge-ai",{action:"remove",...present(["name"])});
  }
  const source=id.match(/^tars:m:sheeturl(?::([0-9]{17,20}))?$/);
  if(source)return command("edge-sheet",{action:"import-url",...(source[1]?{id:source[1]}:{}),...present(["title","source"]),permission:f.permission?.toUpperCase()==="YES"});
  const imported=id.match(/^tars:m:sheetimport:([0-9]{17,20})$/);
  if(imported)return command("edge-sheet",{action:"import",id:imported[1],...present(["links","topic"]),...(f.difficulty?{difficulty:f.difficulty.toLowerCase()}:{})});
  const submit=id.match(/^tars:m:submit:([0-9]{17,20})$/);
  return submit?command("edge-practice",{action:"submit",exercise:submit[1],...present(["solution"])}):null;
}
export async function homeView(env,user,now){
  const [profile,usage,cards,plan,sheets,rank]=await Promise.all([
    getProfile(env.DB,user),aiUsage(env.DB,user,now,aiDailyLimit(env)),
    env.DB.prepare("SELECT COUNT(*) AS n FROM edge_revision_cards WHERE user_id=? AND active=1 AND due_at<=?").bind(user,now).first(),
    env.DB.prepare("SELECT weeks,completed_mask FROM edge_roadmaps WHERE user_id=?").bind(user).first(),
    allSheetStats(env.DB,user),progressionStats(env.DB,user,now)
  ]);
  const done=plan?Array.from({length:plan.weeks},(_,i)=>(plan.completed_mask>>i)&1).reduce((a,b)=>a+b,0):0;
  return v2(
    container(theme.brand,textDisplay("## TARS / Your developer workspace\n"+(profile?"Welcome back. What are we learning today?":"Welcome! Start by setting up your developer profile.")),
      separator(),textDisplay(`**${profile?.daily_minutes??"—"} min** daily focus　 ·　 **${cards.n}** cards due　 ·　 **${usage.remaining}/${usage.limit}** AI requests left\n`+(plan?`Roadmap  ${meter(done,plan.weeks)}  **${done}/${plan.weeks}** weeks`:"No active roadmap yet.")),
      row(button("Ask TARS","form:ask",1,"✨"),button("My profile","profile",2),button("Progress","progress",2))),
    container(theme.learning,textDisplay("### Learn & practice\nBuild skills with guided roadmaps and interactive exercises."),
      row(button("Roadmap","roadmap",1),button("Practice","practice",1),button("Skills","skills"))),
    container(theme.revision,textDisplay(`### Coding library & revision\n**${sheets.sheets}** sheets followed · **${sheets.solved}** unique problems logged · **${cards.n}** cards due`),
      row(button("Explore sheets","sheets",1),button("My sheets","mysheets"),button("Review cards","due",3)),
      row(button("Flashcards","cards"),button("Reminders","daily"))),
    container(0xEAB308,textDisplay(`### ⚡ Level ${rank.level} · ${rank.rank}\n**${rank.xp} XP** · **${rank.verified}** verified solves · **${rank.current} day** streak\n${meter(rank.within,100)} ${rank.within}/100 XP`),row(button("My rank","rank",1),button("Achievements","badges"),button("Accounts","platforms"),button("Community","community",1))),
    container(theme.muted,textDisplay("-# Workspace settings"),row(button("AI settings","ai"),button("System status","status")))
  );
}
export function renderUi(i,content){
  const name=i.data?.name??"edge-ai",a=opt(i,"action"),s=String(content);
  const warning=/^(?:Daily AI limit reached|Connection test failed|AI provider request failed|Learning AI request failed|The experimental request failed|Invalid|Configuration not found|AI is disabled|Enter |Choose |Cannot |Card not found|This card is not due|Card version changed|No matching)/i.test(s);
  const c=warning?theme.warning:theme.brand;
  switch(name){
    case "edge-start":case "edge-profile":case "edge-settings":{
      const lines=s.split("\n"),fields=[];
      // The domain service owns the values; format them as native profile fields.
      for(const line of lines.slice(2)){
        const match=line.match(/^(Experience|Years|Languages|Interests|Goals|Daily commitment|Timezone): (.*)$/);
        if(match)fields.push(field(match[1],match[2],["Experience","Years","Daily commitment","Timezone"].includes(match[1])));
      }
      return payload(embed("👤 Developer profile",fields.length?lines[1]:s,c,fields),[
        row(button("Edit profile","form:profile",1,"✏️"),button("My skills","skills",2),homeButton())
      ]);
    }
    case "edge-skill":return payload(embed("🛠️ Your skills",s,c),[row(button("Add / update skill","form:skill",1),button("View skills","skills"),homeButton())]);
    case "edge-roadmap":{
      const lines=s.split("\n"),id=lines.find(l=>/^Plan ID: [0-9]{17,20}$/.test(l))?.slice(9),progress=s.match(/(\d+)\/(\d+) milestones/);
      const fields=[],buttons=[];
      if(progress&&id){
        fields.push(field("Progress",`${bar(Number(progress[1]),Number(progress[2]))}  ${progress[1]}/${progress[2]} milestones`));
        const daily=s.match(/(\d+) min\/day/);if(daily)fields.push(field("Daily focus",daily[0],true));
        fields.push(field("Plan ID",id,true));
        for(let x=0;x<lines.length;x++){
          const match=lines[x].match(/^(✅|⬜) Week ([1-8]): (.*)$/);
          if(match){
            fields.push(field(`${match[1]} Week ${match[2]} · ${match[3]}`,lines[x+1]??""));
            if(match[1]==="⬜")buttons.push(button("Finish week "+match[2],`done:${id}:${match[2]}`,3));
          }
        }
      }
      const rows=[];
      while(buttons.length)rows.push(row(...buttons.splice(0,4)));
      return payload(embed("🗺️ Your learning roadmap",fields.length?lines.find(l=>l.startsWith("Roadmap:"))??s:s,warning?c:theme.learning,fields),[
        ...rows,row(button("New / replace roadmap","form:roadmap",1),button("View roadmap","roadmap"),homeButton())
      ]);
    }
    case "edge-practice":{
      const id=s.match(/^Exercise ID: ([0-9]{17,20})$/m)?.[1],buttons=[];
      if(id)buttons.push(row(button("Submit solution","form:submit:"+id,3,"✅"),button("Hint 1","hint1"),button("Hint 2","hint2"),button("Hint 3","hint3")));
      else if(a==="hint")buttons.push(row(button("Hint 1","hint1"),button("Hint 2","hint2"),button("Hint 3","hint3")));
      const lines=s.split("\n"),topic=lines.find(l=>l.startsWith("Topic: ")),example=lines.find(l=>l.startsWith("Example: "));
      const fields=[];
      if(id&&topic){fields.push(field("Challenge",topic.slice(7),true),field("Exercise ID",id,true));
        if(example)fields.push(field("Example",example.slice(9)));
      }
      const score=s.match(/^AI estimated score: (\d+)\/100/m);
      if(score)fields.push(field("Estimated score",`${bar(Number(score[1]),100)}  ${score[1]} / 100`));
      const description=id&&topic?lines.slice(3,example?lines.indexOf(example):undefined).join("\n"):s;
      return payload(embed(a==="submit"?"💬 Code review":a==="hint"?"💡 A little help":id?"💻 "+lines[0].slice(0,220):"💻 Coding practice",description,warning?c:theme.learning,fields),[
        ...buttons,row(button("New / replace exercise","form:practice",1),button("View exercise","practice"),homeButton())
      ]);
    }
    case "edge-progress":{
      const lines=s.split("\n"),fields=[];
      for(const line of lines.slice(1)){
        const match=line.match(/^([^:]+): (.*)$/);
        if(match) fields.push(field(match[1],match[2],true));else fields.push(field("Next step",line));
      }
      return payload(embed("📊 Learning progress","Here's your learning activity so far.",theme.learning,fields),[row(button("Roadmap","roadmap",1),button("Revision stats","stats"),homeButton())]);
    }
    case "edge-flashcards":return payload(embed("📚 Flashcards",s,warning?c:theme.revision),[
      row(button("Generate","form:cards",1,"✨"),button("Create manually","form:manual"),button("Review due","due",3)),
      row(button("List cards","cards"),button("Analytics","stats"),homeButton())
    ]);
    case "edge-revision":{
      const id=s.match(/^Card ID: ([0-9]{17,20}:[0-4])$/m)?.[1],version=s.match(/^Version: (\d+)$/m)?.[1],buttons=[];
      if(isCard(id??"")&&version!==undefined){
        if(a==="reveal")buttons.push(row(button("Again","rate:"+id+":"+version+":again",4),button("Hard","rate:"+id+":"+version+":hard",2),button("Good","rate:"+id+":"+version+":good",3),button("Easy","rate:"+id+":"+version+":easy",1)));
        else if(a==="due")buttons.push(row(button("Reveal answer","reveal:"+id,1,"👁️")));
      }
      const fields=[];
      if(id&&version!==undefined){
        const question=s.match(/^Question: ([\s\S]*?)(?:\nAnswer: |\nTry recalling|$(?![\s\S]))/m)?.[1];
        const answer=s.match(/^Answer: ([\s\S]*?)(?:\nRate your recall|$(?![\s\S]))/m)?.[1];
        if(question)fields.push(field("Question",question));
        if(answer)fields.push(field("Answer",answer));
        fields.push(field("Card ID",id,true),field("Version",version,true));
      }
      return payload(embed(a==="stats"?"📈 Revision analytics":a==="rate"?"🧠 Review result":"🧠 Recall & revise",fields.length?(a==="reveal"?"Compare your recall with the answer. How well did you remember it?":"Take a moment to recall the answer before revealing it."):s,warning?c:theme.revision,fields),[
        ...buttons,row(button("Next due card","due",1),button("Flashcards","cards"),button("Analytics","stats"),homeButton())
      ]);
    }
    case "edge-daily":return payload(embed("🔔 Daily reminders",s,theme.revision),[
      row(button("Set reminder","form:daily",1),button("Disable","dailyoff",4),button("Check status","daily"),homeButton())
    ]);
    case "edge-ai":{
      const lines=s.split("\n"),fields=[];
      if(a==="list"&&lines[0].startsWith("AI mode:"))for(const line of lines.slice(1)){
        const match=line.match(/^(.+?): (.+)$/);
        if(match)fields.push(field(match[1],match[2]));
      }
      return payload(embed("✨ AI mentor settings",fields.length?lines[0]:s,warning?c:theme.ai,fields),[
      row(button("Connect provider","setupai",1),button("Test","form:aitest"),button("Select","form:aiselect"),button("Remove","form:airemove",4)),
      row(button("Enable AI","aion",3),button("Disable AI","aioff",4),button("Use fallback","fallback")),
      row(button("Memory on","historyon",3),button("Memory off","historyoff"),button("Clear memory","clearhistory")),
      row(button("View settings","ai"),button("Ask TARS","form:ask",1),homeButton())
    ]);
    }
    case "edge-ask":return payload(embed(warning?"⚠️ AI request":"✨ TARS answers",s,warning?c:theme.ai),[row(button("Ask another question","form:ask",1),button("AI settings","ai"),homeButton())]);
    case "edge-status":{
      const usage=s.match(/Daily AI usage: (\d+)\/(\d+); (\d+) remaining; resets (.+?)\./);
      return payload(embed("🟢 System status",s,c,usage?[field("AI allowance",`${bar(Number(usage[1]),Number(usage[2]))}  ${usage[1]}/${usage[2]}`)]:[]),[row(button("Refresh","status",1),homeButton())]);
    }
    case "edge-reminder":return payload(embed("🔔 Test reminder",s,c),[row(button("Daily reminders","daily",1),homeButton())]);
    default:return payload(embed("TARS",s,c),[row(homeButton())]);
  }
}
