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
  if(i.data?.component_type!==undefined&&i.data.component_type!==2)return null;
  const id=i.data?.custom_id;
  if(typeof id!=="string"||!id.startsWith("tars:"))return null;
  const raw=id.slice(5);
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
  const submit=id.match(/^tars:m:submit:([0-9]{17,20})$/);
  return submit?command("edge-practice",{action:"submit",exercise:submit[1],...present(["solution"])}):null;
}
export async function homeView(env,user,now){
  const [profile,usage,cards,plan]=await Promise.all([
    getProfile(env.DB,user),aiUsage(env.DB,user,now,aiDailyLimit(env)),
    env.DB.prepare("SELECT COUNT(*) AS n FROM edge_revision_cards WHERE user_id=? AND active=1 AND due_at<=?").bind(user,now).first(),
    env.DB.prepare("SELECT weeks,completed_mask FROM edge_roadmaps WHERE user_id=?").bind(user).first()
  ]);
  const done=plan?Array.from({length:plan.weeks},(_,i)=>(plan.completed_mask>>i)&1).reduce((a,b)=>a+b,0):0;
  return payload(embed("Your TARS workspace",profile?"Ready to learn something new? Pick up where you left off.":"Welcome! Set up your developer profile to personalize your learning.",theme.brand,[
    field("📚 Daily focus",profile?.daily_minutes?profile.daily_minutes+" min/day":"Set your study time",true),
    field("🧠 Cards due",String(cards.n),true),
    field("⚡ AI remaining",`${usage.remaining}/${usage.limit}`,true),
    field("🗺️ Roadmap",plan?`${bar(done,plan.weeks)}  ${done}/${plan.weeks}`:"Create a roadmap to guide your learning."),
    field("Today","Ask a question, solve a practice challenge, or review a few flashcards.")
  ]),[
    row(button("Ask TARS","form:ask",1,"✨"),button("My profile","profile",2,"👤"),button("Progress","progress",2,"📊")),
    row(button("Roadmap","roadmap",1,"🗺️"),button("Practice","practice",1,"💻"),button("Review cards","due",1,"🧠")),
    row(button("Flashcards","cards",2,"📚"),button("Reminders","daily",2,"🔔"),button("AI settings","ai",2,"⚙️")),
    row(button("Skills","skills",2),button("System status","status",2))
  ]);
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
