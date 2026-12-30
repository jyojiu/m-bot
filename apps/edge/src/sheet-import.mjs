// Import only explicitly authorized, public GitHub problem-list files. No HTML,
// script execution, browser automation, publisher scraping or credential forwarding.
const MAX_BYTES=256*1024,MAX_PROBLEMS=500;
export function manifestUrl(input){
  if(typeof input!=="string"||input.length>500||/[\\%\s]/.test(input))throw new Error("Unsupported source");
  const u=new URL(input);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash)throw new Error("Unsupported source");
  const parts=u.pathname.split("/").slice(1);
  if(u.hostname==="github.com"&&parts[2]==="blob")parts.splice(2,1);
  else if(u.hostname!=="raw.githubusercontent.com")throw new Error("Unsupported source");
  if(parts.length<4||parts.some(p=>!p||p==="."||p===".."||!/^[a-zA-Z0-9._~@+-]+$/.test(p)))throw new Error("Unsupported source");
  const format=parts.at(-1).match(/\.(csv|json|txt|md)$/i)?.[1]?.toLowerCase();
  if(!format)throw new Error("Unsupported source");
  return {url:"https://raw.githubusercontent.com/"+parts.join("/"),format};
}
async function readManifest(request,url){
  const r=await request(url,{method:"GET",headers:{Accept:"text/plain, application/json, text/csv, text/markdown"},redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!r.ok||r.redirected||!r.body||/text\/html|application\/xhtml/i.test(r.headers.get("content-type")??""))throw new Error("File unreachable");
  if(Number(r.headers.get("content-length"))>MAX_BYTES)throw new Error("File too large");
  const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let n=0,out="";
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>MAX_BYTES){await reader.cancel();throw new Error("File too large");}out+=decoder.decode(value,{stream:true});}return out+decoder.decode();}finally{reader.releaseLock();}
}
// Quoted CSV, including escaped quotes and CRLF line endings.
function csvRows(s){
  const rows=[];let row=[],field="",quoted=false,closed=false;
  const endField=()=>{row.push(field);field="";closed=false;};
  const endRow=()=>{endField();if(row.some(v=>v.trim()))rows.push(row);row=[];};
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(quoted){if(ch==='"'){if(s[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=ch;continue;}
    if(ch===","){endField();continue;}
    if(ch==="\n"||ch==="\r"){if(ch==="\r"&&s[i+1]==="\n")i++;endRow();continue;}
    if(closed)throw new Error("Malformed CSV");
    if(ch==='"'){if(field)throw new Error("Malformed CSV");quoted=true;continue;}
    field+=ch;
  }
  if(quoted)throw new Error("Malformed CSV");
  if(field||row.length||closed)endRow();
  if(!rows.length)return [];
  const header=rows.shift().map(x=>x.trim().toLowerCase());
  const url=header.findIndex(x=>x==="url"||x==="link"),topic=header.indexOf("topic"),difficulty=header.indexOf("difficulty");
  if(url<0)throw new Error("CSV needs a url column");
  return rows.map(r=>({url:r[url],topic:r[topic],difficulty:r[difficulty]}));
}
export function parseManifest(text,format,identify){
  const input=text.replace(/^\uFEFF/,"");
  let rows;
  if(format==="json"){
    const parsed=JSON.parse(input);
    rows=Array.isArray(parsed)?parsed:parsed?.problems;
    if(!Array.isArray(rows))throw new Error("JSON needs a problem array");
  }else if(format==="csv")rows=csvRows(input);
  else if(format==="txt"||format==="md"){
    // Extract URLs only. Do not retain markdown headings, page prose or solutions.
    rows=Array.from(input.matchAll(/https:\/\/[^\s<>()\[\]"'\x60]+/gi),m=>m[0].replace(/[.,;!]+$/,""));
  }else throw new Error("Unsupported format");
  let skipped=0,duplicates=0;const records=new Map();
  for(const r of rows){
    const url=typeof r==="string"?r:r?.url;
    if(typeof url!=="string"){skipped++;continue;}
    let p;try{p=identify(url.trim());}catch{skipped++;continue;}
    if(records.has(p.key)){duplicates++;continue;}
    const topic=typeof r?.topic==="string"?r.topic.trim():"";
    const safeTopic=topic&&topic.length<=50&&/[\p{L}\p{N}]/u.test(topic)&&!/[\x00-\x1f\x7f*]/.test(topic)?topic:"Uncategorized";
    const difficulty=typeof r?.difficulty==="string"?r.difficulty.trim().toLowerCase():"";
    records.set(p.key,{...p,topic:safeTopic,difficulty:["easy","medium","hard","unclassified"].includes(difficulty)?difficulty:"unclassified"});
    if(records.size>MAX_PROBLEMS)throw new Error("Too many problems");
  }
  return {records:[...records.values()],skipped,duplicates};
}
export async function loadManifest(input,request,identify){
  const source=manifestUrl(input);
  const text=await readManifest(request,source.url);
  return {...source,...parseManifest(text,source.format,identify)};
}
