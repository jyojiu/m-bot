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
// Never expose upstream response bodies or arbitrary exception text to Discord.
class ImportError extends Error {
  constructor(message,retryable=false){super(message);this.retryable=retryable;}
}
async function readManifest(request,url,api=false){
  let r;
  try{
    r=await request(url,{method:"GET",headers:{Accept:api?"application/vnd.github.raw+json":"*/*","User-Agent":"TARS-Edge"},redirect:"manual",signal:AbortSignal.timeout(8000)});
  }catch(error){
    const timedOut=error?.name==="TimeoutError"||error?.name==="AbortError";
    throw new ImportError(timedOut?"GitHub request timed out.":"GitHub request failed before an HTTP response (network or Worker request error).",true);
  }
  // Older Workers reject redirect:"error" before sending the request.
  // Manual mode never follows a Location header; reject 3xx ourselves.
  if(r.status>=300&&r.status<400)throw new ImportError(`GitHub returned redirect HTTP ${r.status}; redirects are blocked.`,true);
  if(!r.ok)throw new ImportError(`GitHub returned HTTP ${r.status}.`,true);
  if(r.redirected||!r.body||/text\/html|application\/xhtml/i.test(r.headers.get("content-type")??""))throw new ImportError("GitHub did not return a raw file.",true);
  if(Number(r.headers.get("content-length"))>MAX_BYTES)throw new ImportError("The file exceeds 256 KB.");
  const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let n=0,out="";
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>MAX_BYTES){await reader.cancel();throw new ImportError("The file exceeds 256 KB.");}out+=decoder.decode(value,{stream:true});}
    return out+decoder.decode();
  }catch(e){if(e instanceof ImportError)throw e;if(e instanceof TypeError)throw new ImportError("The file could not be decoded as UTF-8.");throw new ImportError("The GitHub response could not be read.",true);}
  finally{reader.releaseLock();}
}
// The raw URL was already validated: build the API URL from its repo/ref/path,
// never from a remote redirect or from arbitrary user-supplied hosts.
function apiFallback(raw){
  const [owner,repo,ref,...path]=new URL(raw).pathname.slice(1).split("/");
  if(!path.length)return null;
  const url=new URL("https://api.github.com/repos/"+encodeURIComponent(owner)+"/"+encodeURIComponent(repo)+"/contents/"+path.map(encodeURIComponent).join("/"));
  url.searchParams.set("ref",ref);
  return url.href;
}
export function importFailureMessage(error){
  if(error instanceof ImportError)return error.message;
  const known={"Malformed CSV":"The CSV has malformed quoting.","CSV needs a url column":"CSV needs a url or link column.","JSON needs a problem array":"JSON must contain an array of problem links or a problems array.","Too many problems":"The file has more than 500 distinct supported problems.","Unsupported format":"Use CSV, JSON, TXT or Markdown.","Unsupported source":"Use a public GitHub file URL."};
  if(error instanceof SyntaxError)return "The JSON file is not valid JSON.";
  return Object.hasOwn(known,error?.message)?known[error.message]:"The file could not be read or parsed.";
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
  let text;
  try{text=await readManifest(request,source.url);}
  catch(error){
    if(!error.retryable)throw error;
    const fallback=apiFallback(source.url);
    if(!fallback)throw error;
    try{text=await readManifest(request,fallback,true);}
    catch(second){throw new ImportError("Raw download: "+importFailureMessage(error)+" GitHub API fallback: "+importFailureMessage(second));}
  }
  return {...source,...parseManifest(text,source.format,identify)};
}
