import {loadManifest,manifestUrl,importFailureMessage} from "./sheet-import.mjs";
import {catalog,seedCatalog} from "./sheet-catalog.mjs";
import {button,linkButton,row,select,container,textDisplay,section,separator,v2,meter,clean} from "./discord-v2.mjs";
const color=0x5667E8,green=0x14B8A6,muted=0x64748B;
const opt=(i,n)=>i.data?.options?.find(o=>o.name===n)?.value;
const actions=["explore","details","follow","list","custom","import","import-url","view","problem","next","solve"];
const difficulties=["easy","medium","hard","unclassified"];
export const sheetCommand={name:"edge-sheet",description:"Explore, follow and track coding problem sheets",options:[
 {name:"action",description:"Coding sheet action",type:3,required:true,choices:actions.map(value=>({name:value,value}))},
 {name:"catalog",description:"Catalog sheet",type:3,choices:catalog.map(c=>({name:c.title,value:c.id}))},
 {name:"id",description:"Followed sheet ID",type:3,max_length:20},
 {name:"title",description:"Custom sheet title",type:3,max_length:100},
 {name:"links",description:"Direct problem links separated by whitespace",type:3,max_length:4000},
 {name:"source",description:"Authorized public GitHub CSV, JSON, TXT or Markdown file URL",type:3,max_length:500},
 {name:"permission",description:"I am authorized to import this file",type:5},
 {name:"topic",description:"Topic for imported links or view filter",type:3,max_length:50},
 {name:"difficulty",description:"Difficulty for imported links",type:3,choices:difficulties.map(value=>({name:value,value}))},
 {name:"page",description:"Page number",type:4,min_value:1,max_value:100},
 {name:"position",description:"Problem number",type:4,min_value:1,max_value:10000}
]};
const nav=()=>row(button("Explore","sheets"),button("My sheets","mysheets"),button("Home","home"));
const notice=(title,body)=>v2(container(color,textDisplay(`## ${title}\n${body}`),separator(),nav()));
const idValid=id=>typeof id==="string"&&/^\d{17,20}$/.test(id);
const catalogItem=id=>catalog.find(c=>c.id===id);
function titleCase(str){return str.replace(/-/g," ").replace(/\b\w/g,x=>x.toUpperCase());}
// Canonicalize only allowlisted direct problem URLs; never fetch imported URLs.
export function problemIdentity(value){
  const u=new URL(value);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.href.length>500)throw new Error("Invalid URL");
  const host=u.hostname.toLowerCase().replace(/^www\./,""),path=u.pathname.replace(/\/+$/,"");
  let m;
  if(host==="leetcode.com"&&(m=path.match(/^\/problems\/([a-z0-9-]+)(?:\/.*)?$/i))){
    const slug=m[1].toLowerCase();return {key:"leetcode:"+slug,platform:"leetcode",url:"https://leetcode.com/problems/"+slug+"/",title:titleCase(slug)};
  }
  if(host==="codeforces.com"&&(m=path.match(/^\/(?:problemset\/problem\/(\d+)\/([a-z0-9]+)|contest\/(\d+)\/problem\/([a-z0-9]+))$/i))){
    const contest=String(Number(m[1]??m[3])),index=(m[2]??m[4]).toUpperCase();
    if(!/^\d{1,10}$/.test(contest)||index.length>8)throw new Error("Invalid contest");
    return {key:`codeforces:${contest}:${index}`,platform:"codeforces",url:`https://codeforces.com/problemset/problem/${contest}/${index}`,title:`Codeforces ${contest}${index}`};
  }
  if(host==="cses.fi"&&(m=path.match(/^\/problemset\/task\/(\d+)$/))){
    return {key:"cses:"+m[1],platform:"cses",url:"https://cses.fi/problemset/task/"+m[1],title:"CSES "+m[1]};
  }
  if(host==="atcoder.jp"&&(m=path.match(/^\/contests\/([a-z0-9_-]+)\/tasks\/([a-z0-9_-]+)$/i))){
    return {key:"atcoder:"+m[1]+":"+m[2],platform:"atcoder",url:`https://atcoder.jp/contests/${m[1]}/tasks/${m[2]}`,title:"AtCoder "+m[2]};
  }
  // Link-only imports: no content is fetched from publisher websites.
  if(host==="geeksforgeeks.org"&&(m=path.match(/^\/problems\/([a-z0-9_-]+)(?:\/1)?$/i))){
    const slug=m[1].toLowerCase();return {key:"geeksforgeeks:"+slug,platform:"geeksforgeeks",url:`https://www.geeksforgeeks.org/problems/${slug}/1`,title:titleCase(slug)};
  }
  if(host==="takeuforward.org"&&(m=path.match(/^\/practice\/dsa\/([a-z0-9_,.'-]+)$/i))){
    const slug=m[1].toLowerCase(),query=new URLSearchParams();
    for(const key of ["category","source"]){const v=u.searchParams.get(key);if(v&&/^[a-z0-9_-]{1,80}$/i.test(v))query.set(key,v);}
    return {key:"takeuforward:"+slug,platform:"takeuforward",url:`https://takeuforward.org/practice/dsa/${slug}`+(query.size?"?"+query.toString():""),title:titleCase(slug)};
  }
  throw new Error("Unsupported direct problem link");
}
const sheet=(db,user,id)=>db.prepare("SELECT * FROM edge_sheets WHERE id=? AND user_id=?").bind(id,user).first();
function insertProblems(db,user,id,records){
  const data=JSON.stringify(records);
  // Atomic capacity check and insert; unique canonical problem keys ensure retry safety.
  return db.prepare(`WITH incoming AS (
      SELECT json_extract(j.value,'$.key') AS k,json_extract(j.value,'$.url') AS url,
      json_extract(j.value,'$.title') AS title,json_extract(j.value,'$.topic') AS topic,
      json_extract(j.value,'$.difficulty') AS difficulty, MIN(CAST(j.key AS INTEGER)) AS ordinal
      FROM json_each(?) j GROUP BY k
    ), fresh AS (
      SELECT * FROM incoming WHERE NOT EXISTS(SELECT 1 FROM edge_sheet_problems p WHERE p.sheet_id=? AND p.problem_key=incoming.k)
    )
    INSERT OR IGNORE INTO edge_sheet_problems(sheet_id,problem_key,url,title,topic,difficulty,position)
    SELECT ?,k,url,title,topic,difficulty,
      (SELECT COALESCE(MAX(position),0) FROM edge_sheet_problems WHERE sheet_id=?) + ROW_NUMBER() OVER (ORDER BY ordinal)
    FROM fresh WHERE EXISTS(SELECT 1 FROM edge_sheets WHERE id=? AND user_id=?)
      AND (SELECT COUNT(*) FROM edge_sheet_problems WHERE sheet_id=?) + (SELECT COUNT(*) FROM fresh) <= 500`)
    .bind(data,id,id,id,id,user,id);
}
async function addProblems(db,user,id,records){
  return (await insertProblems(db,user,id,records).run()).meta.changes;
}
async function summary(db,user,id,topic=null){
 return db.prepare(`SELECT COUNT(*) AS total,COALESCE(SUM(s.problem_key IS NOT NULL),0) AS done
 FROM edge_sheet_problems p LEFT JOIN edge_problem_solves s ON s.problem_key=p.problem_key AND s.user_id=?
 WHERE p.sheet_id=? AND (? IS NULL OR p.topic=?)`).bind(user,id,topic,topic).first();
}
export async function allSheetStats(db,user){
 const row=await db.prepare(`SELECT COUNT(*) AS sheets,(SELECT COUNT(*) FROM edge_problem_solves WHERE user_id=?) AS solved
 FROM edge_sheets WHERE user_id=?`).bind(user,user).first();return row;
}
function explore(){
 const featured=catalog.slice(0,4);
 return v2(container(color,textDisplay("## 🗂️ Coding sheet library\nChoose a learning path. Follow an original preloaded collection or open a publisher’s sheet and import the problem links."),separator(),
 ...featured.map(c=>section(`**${c.title}**\n-# ${c.type==="preloaded"?"Ready to start":"Source & import"} · ${c.description}`,button("Details","sheetdetails:"+c.id))),
 select("sheetcatalog","Browse all "+catalog.length+" sheets",catalog.map(c=>({label:c.title,value:c.id,description:c.type==="preloaded"?"Preloaded problem links":"Publisher source · import links"})))),
 container(muted,textDisplay("### Your workspace"),row(button("My sheets","mysheets",1),button("Create custom","form:sheetcustom"),button("Import file URL","form:sheeturl",1),button("Home","home"))));
}
function details(c){
 if(!c)return notice("Sheet unavailable","Choose a sheet from the catalog.");
 return v2(container(color,textDisplay(`## ${c.title}\n${c.description}`),separator(),
 textDisplay(c.type==="preloaded"?`**${seedCatalog(c.id).length}** preloaded links ready for tracking.`:"The official source opens in your browser. Follow this sheet to track progress, then add direct problem links or import an authorized GitHub list file. Publisher problems are not automatically loaded."),
 row(button("Follow sheet","sheetfollow:"+c.id,1),...(c.url?[linkButton("Open official source",c.url)]:[]))),container(muted,nav()));
}
async function listing(db,user){
 const {results}=await db.prepare(`SELECT sh.id,sh.title,COUNT(p.problem_key) AS total,COUNT(s.problem_key) AS done
 FROM edge_sheets sh LEFT JOIN edge_sheet_problems p ON p.sheet_id=sh.id
 LEFT JOIN edge_problem_solves s ON s.user_id=sh.user_id AND s.problem_key=p.problem_key
 WHERE sh.user_id=? GROUP BY sh.id ORDER BY sh.created_at DESC LIMIT 20`).bind(user).all();
 return v2(container(color,textDisplay("## 📚 My coding sheets\n"+(results.length?"Pick a sheet to continue.":"You haven't followed a sheet yet.")),
 ...(results.length?[separator(),textDisplay(results.slice(0,8).map(s=>`**${clean(s.title)}**\n${meter(s.done,s.total)}  ${s.done}/${s.total} logged`).join("\n\n")),
 select("sheetopen","Open a followed sheet",results.map(s=>({label:s.title.slice(0,100),value:s.id,description:`${s.done}/${s.total} logged`})) )]:[])),
 container(muted,row(button("Explore sheets","sheets",1),button("Create custom","form:sheetcustom"),button("Import file URL","form:sheeturl",1),button("Home","home"))));
}
const topicFilter=(topic)=>typeof topic==="string"&&topic.length&&topic.length<=50?topic:null;
async function view(db,user,sh,requestedPage,topic){
 const stats=await summary(db,user,sh.id,topic);
 const pages=Math.max(1,Math.ceil(stats.total/5)),page=Math.max(1,Math.min(pages,Number.isInteger(requestedPage)?requestedPage:1));
 const {results}=await db.prepare(`SELECT p.*,s.problem_key IS NOT NULL AS solved,COALESCE(s.verified,0) AS verified FROM edge_sheet_problems p
 LEFT JOIN edge_problem_solves s ON s.user_id=? AND s.problem_key=p.problem_key
 WHERE p.sheet_id=? AND (? IS NULL OR p.topic=?) ORDER BY p.position LIMIT 5 OFFSET ?`).bind(user,sh.id,topic,topic,(page-1)*5).all();
 const {results:topics}=await db.prepare("SELECT topic,COUNT(*) AS count FROM edge_sheet_problems WHERE sheet_id=? GROUP BY topic ORDER BY topic LIMIT 24").bind(sh.id).all();
 const body=[textDisplay(`## ${clean(sh.title)}\n-# Sheet ID: ${sh.id}\n${meter(stats.done,stats.total)} **${stats.done}/${stats.total}** tracked problems logged · ${stats.total?Math.round(stats.done/stats.total*100):0}%\n-# ${topic?clean(topic):"All topics"} · Page ${page}/${pages}`),separator()];
 if(results.length){
   body.push(...results.map(p=>section(`${p.verified?"🛡️":p.solved?"✅":"○"} **${p.position}. ${clean(p.title)}**\n-# ${clean(p.topic)} · ${p.difficulty}`,linkButton("Open problem",p.url))),
     select("sheetproblem:"+sh.id,"Open a problem",results.map(p=>({label:`${p.position}. ${p.title}`.slice(0,100),value:String(p.position),description:p.verified?"Verified":p.solved?"Self-reported":"Not logged"}))));
 }else body.push(textDisplay("No tracked problems here yet. Import direct problem links from the source."));
 if(topics.length)body.push(select("sheettopic:"+sh.id,"Filter by topic",[{label:"All topics",value:"*"},...topics.map(t=>({label:t.topic.slice(0,100),value:t.topic,description:t.count+" problems"}))]));
 // Topic-specific pagination carries the topic via a select value rather than unsafe custom IDs.
 if(topic)body.push(select("sheetpage:"+sh.id,"Choose a page (filtered view)",Array.from({length:Math.min(pages,25)},(_,n)=>{const p=Math.max(1,Math.min(page-12,pages-24))+n;return {label:"Page "+p,value:JSON.stringify([p,topic]),default:p===page};})));
 else body.push(row(button("Previous","sheetpage:"+sh.id+":"+Math.max(1,page-1),2,page===1),button("Next page","sheetpage:"+sh.id+":"+Math.min(pages,page+1),2,page===pages)));
 body.push(row(button("Next unsolved","sheetnext:"+sh.id,1),button("Import links","form:sheetimport:"+sh.id),button("Import file URL","form:sheeturl:"+sh.id,1),...(sh.source_url?[linkButton("Source",sh.source_url)]:[])));
 return v2(container(color,...body),container(muted,nav()));
}
async function problemCard(db,user,sh,p){
 if(!p)return notice("No problem found","All tracked problems may already be logged, or this sheet is empty.");
 const logged=await db.prepare("SELECT verified,verified_xp,synced_from FROM edge_problem_solves WHERE user_id=? AND problem_key=?").bind(user,p.problem_key).first();
 return v2(container(logged?green:color,textDisplay(`## ${clean(p.title)}\n-# ${clean(sh.title)} · Problem ${p.position}\n${clean(p.topic)} · ${p.difficulty}\n\n${logged?"✅ Logged as solved"+(logged.verified?` (verified · ${logged.verified_xp} XP)`:logged.synced_from==="leetcode"?" (LeetCode synced · 5 personal XP)":" (self-reported · 5 personal XP)"):"○ Not logged yet. Solve on the original platform, then mark it complete."}`),
 separator(),row(linkButton("Open problem",p.url),button("Mark solved","sheetsolve:"+sh.id+":"+p.position,3,!!logged),button("Next unsolved","sheetnext:"+sh.id,1))),
 container(muted,row(button("Back to sheet","sheetview:"+sh.id),button("My sheets","mysheets"),button("Home","home"))));
}
export async function dispatchSheet(i,env,user,now,request=fetch){
 const db=env.DB,a=opt(i,"action")??"explore",id=opt(i,"id");
 if(a==="explore")return explore();
 if(a==="details")return details(catalogItem(opt(i,"catalog")));
 if(a==="list")return listing(db,user);
 if(a==="import-url"){
   const source=opt(i,"source"),title=opt(i,"title");
   if(opt(i,"permission")!==true)return notice("Import permission required","Confirm that you own the list or have permission to import it.");
   let existing;
   if(id!==undefined){if(!idValid(id)||(existing=await sheet(db,user,id))===null)return notice("Sheet unavailable","This sheet is not in your workspace.");}
   else if(typeof title!=="string"||!title.trim()||title.length>100||/[\x00-\x1f\x7f]/.test(title))return notice("Name your sheet","Enter a title for the imported sheet.");
   try{manifestUrl(source);}catch{return notice("Unsupported file URL","Use a public GitHub CSV, JSON, TXT or Markdown file you are authorized to import. Publisher webpages, private URLs and other hosts are not fetched.");}
   let data;
   try{data=await loadManifest(source,request,problemIdentity);}catch(error){return notice("Import failed",importFailureMessage(error)+" No problems were added. Check that the file is public, UTF-8, and within 256 KB and 500 unique problems.");}
   if(!data.records.length)return notice("No supported problems","The file had no direct LeetCode, Codeforces, CSES, AtCoder, GeeksforGeeks or TakeUforward links. No sheet was created.");
   const target=id??i.id;
   let n;
   if(existing){n=await addProblems(db,user,target,data.records);}
   else{
     // D1 batch is atomic: the sheet and problems are created together or neither.
     const results=await db.batch([
       db.prepare(`INSERT OR IGNORE INTO edge_sheets(id,user_id,catalog_id,title,source_url,created_at)
       SELECT ?,?,NULL,?,?,? WHERE (SELECT COUNT(*) FROM edge_sheets WHERE user_id=?)<20`).bind(target,user,title.trim(),data.url,now,user),
       insertProblems(db,user,target,data.records)
     ]);
     n=results[1].meta.changes;
     if(!await sheet(db,user,target))return notice("Sheet limit reached","This staging account can retain up to 20 sheets.");
   }
   return v2(container(color,textDisplay(`## File import complete\n**${n}** new problems added · **${data.duplicates}** duplicate links in file · **${data.skipped}** unsupported entries skipped.\n-# Existing duplicates are skipped; imports that exceed the 500-problem sheet limit add nothing.`),row(button("Open sheet","sheetview:"+target,1),button("Import another file","form:sheeturl:"+target))),container(muted,nav()));
 }

 if(a==="follow"||a==="custom"){
   const c=a==="follow"?catalogItem(opt(i,"catalog")):null,title=c?.title??opt(i,"title");
   if((a==="follow"&&!c)||typeof title!=="string"||!title.trim()||title.length>100||/[\x00-\x1f\x7f]/.test(title))return notice("Check the sheet","Choose a catalog sheet or enter a title.");
   const cid=c?.id??null;
   await db.prepare(`INSERT OR IGNORE INTO edge_sheets(id,user_id,catalog_id,title,source_url,created_at)
   SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM edge_sheets WHERE user_id=?)<20`).bind(i.id,user,cid,title.trim(),c?.url??null,now,user).run();
   const sh=c?await db.prepare("SELECT * FROM edge_sheets WHERE user_id=? AND catalog_id=?").bind(user,c.id).first():await sheet(db,user,i.id);
   if(!sh)return notice("Sheet limit reached","This staging account can retain up to 20 sheets.");
   if(c){const seeds=seedCatalog(c.id).map(x=>({...problemIdentity(x.url),topic:x.topic,difficulty:x.difficulty}));if(seeds.length)await addProblems(db,user,sh.id,seeds);}
   return view(db,user,sh,1,null);
 }
 if(!idValid(id))return notice("Choose a sheet","Open My sheets and select the sheet first.");
 const sh=await sheet(db,user,id);
 if(!sh)return notice("Sheet unavailable","This sheet is not in your workspace.");
 if(a==="view")return view(db,user,sh,opt(i,"page"),topicFilter(opt(i,"topic")));
 if(a==="import"){
  const input=opt(i,"links"),topic=opt(i,"topic")??"Uncategorized",difficulty=opt(i,"difficulty")??"unclassified";
  if(typeof input!=="string"||input.length>4000||typeof topic!=="string"||!topic.trim()||topic.length>50||!/[\p{L}\p{N}]/u.test(topic)||/[\x00-\x1f\x7f*]/.test(topic)||!difficulties.includes(difficulty))return notice("Invalid import","Use 1–50 direct HTTPS problem links and an optional topic/difficulty.");
  const links=input.trim().split(/\s+/);if(!links.length||links.length>50)return notice("Invalid import","Use 1–50 direct problem links at a time.");
  let records;
  try{records=links.map(url=>({...problemIdentity(url),topic:topic.trim(),difficulty}));}catch{return notice("Unsupported URL","Only direct LeetCode, Codeforces, CSES, AtCoder, GeeksforGeeks and TakeUforward problem links are supported. No links were imported.");}
  const n=await addProblems(db,user,id,records);
  return v2(container(color,textDisplay(`## Import complete\nAdded **${n}** new problems. Existing duplicates are skipped; each sheet is limited to 500 problems.`),row(button("Open sheet","sheetview:"+id,1),button("Import more","form:sheetimport:"+id))),container(muted,nav()));
 }
 const position=opt(i,"position");
 let p;
 if(a==="next")p=await db.prepare(`SELECT p.* FROM edge_sheet_problems p WHERE p.sheet_id=? AND NOT EXISTS(SELECT 1 FROM edge_problem_solves s WHERE s.user_id=? AND s.problem_key=p.problem_key) ORDER BY p.position LIMIT 1`).bind(id,user).first();
 else if((a==="problem"||a==="solve")&&Number.isInteger(position)&&position>=1)p=await db.prepare("SELECT * FROM edge_sheet_problems WHERE sheet_id=? AND position=?").bind(id,position).first();
 if(a==="solve"&&p){
   const canonical=problemIdentity(p.url);
   await db.prepare("INSERT OR IGNORE INTO edge_problem_solves(user_id,problem_key,platform,url,solved_at) VALUES(?,?,?,?,?)").bind(user,canonical.key,canonical.platform,canonical.url,now).run();
 }
 return problemCard(db,user,sh,p);
}
