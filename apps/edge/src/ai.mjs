// Fixed HTTPS endpoints only: API keys must never be forwarded to arbitrary URLs.
import { reserveAiRequest, aiDailyLimit } from "./store.mjs";
const endpoints = Object.freeze({
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
});
const system = "You are TARS, a concise software engineering learning assistant. Answer coding questions only. Never request passwords, tokens or private information.";
const encoder = new TextEncoder(), decoder = new TextDecoder();
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2,"0")).join("");
function unhex(text) {
  if (typeof text !== "string" || text.length % 2 || !/^[a-f0-9]+$/i.test(text)) throw new Error("Invalid hex");
  return Uint8Array.from(text.match(/../g), b => parseInt(b, 16));
}
async function master(env) {
  if (!/^[0-9a-f]{64}$/i.test(env.AI_ENCRYPTION_KEY ?? "")) throw new Error("Encryption unavailable");
  return crypto.subtle.importKey("raw", unhex(env.AI_ENCRYPTION_KEY), "AES-GCM", false, ["encrypt","decrypt"]);
}
const aad = row => encoder.encode(JSON.stringify([row.id,row.user_id,row.name,row.provider,row.model]));
export async function sealKey(env, row, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name:"AES-GCM",iv,additionalData:aad(row) },await master(env),encoder.encode(key));
  return "v1." + hex(iv) + "." + hex(new Uint8Array(data));
}
export async function openKey(env, row) {
  const [version, iv, data] = row.sealed_key.split(".");
  if (version !== "v1" || iv?.length !== 24) throw new Error("Invalid encrypted key");
  return decoder.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unhex(iv),additionalData:aad(row)},await master(env),unhex(data)));
}

class ProviderFailure extends Error {}
function providerFailure(status) {
  const reasons = {
    400:"The provider rejected the model or request parameters.",
    401:"The API key is invalid or expired.",
    402:"The provider requires billing or available credits.",
    403:"The API key or account lacks permission for this model.",
    404:"The requested model was not found or is unavailable.",
    422:"The provider could not process this request.",
    429:"The provider rate limit or quota was reached."
  };
  return new ProviderFailure(`HTTP ${status}: ${reasons[status] ?? (status >= 500 ? "Provider service temporarily unavailable." : "Provider rejected the request.")}`);
}
const safeProviderFailure = error => error instanceof ProviderFailure ? error.message : "Unexpected provider request failure.";
export async function providerAnswer(config, key, messages, request = fetch, limit = 512, maxChars = 1900) {
  if (!Object.hasOwn(endpoints, config.provider)) throw new Error("Unknown provider");
  const anthropic = config.provider === "anthropic";
  const headers = { "Content-Type": "application/json", ...(anthropic
    ? { "x-api-key":key,"anthropic-version":"2026-10-21" } : { Authorization:`Bearer ${key}` }) };
  const body = anthropic
    ? { model:config.model, max_tokens:limit, system, messages }
    : { model:config.model, [config.provider === "gemini" ? "max_tokens" : "max_completion_tokens"]:limit,
        messages:[{role:"system",content:system},...messages] };
  // GPT-OSS uses part of max_completion_tokens for reasoning; keep simple
  // mentor replies within the small staging token budget.
  if (config.provider === "groq" && /^openai\/gpt-oss-(20b|120b)$/.test(config.model)) {
    body.reasoning_effort = "low";
    body.include_reasoning = false;
  }
  let response;
  try {
    response = await request(endpoints[config.provider], {
      // Older Workers compatibility dates do not support redirect:"error".
      // Manual mode prevents forwarding credentials and lets us reject 3xx.
      method:"POST", headers, body:JSON.stringify(body), redirect:"manual", signal:AbortSignal.timeout(15000)
    });
  } catch (error) {
    throw new ProviderFailure(error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "The provider request timed out." : "Could not reach the provider (network or redirect failure).");
  }
  if (response.status >= 300 && response.status < 400) throw new ProviderFailure("The provider returned an unexpected redirect; blocked to protect your API key.");
  if (!response.ok) throw providerFailure(response.status);
  let data;
  try { data = await response.json(); } catch { throw new ProviderFailure("The provider returned invalid JSON."); }
  const content = anthropic && Array.isArray(data.content)
    ? data.content.filter(x=>x.type==="text").map(x=>x.text).join("\n")
    : data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new ProviderFailure(data?.choices?.[0]?.finish_reason === "length" || data?.stop_reason === "max_tokens"
      ? "The model exhausted the output token limit before returning visible text."
      : "The provider returned no visible answer.");
  }
  return content.trim().slice(0,maxChars);
}

const actions = ["setup","list","test","select","remove","enable","disable","fallback","history-on","history-off","history-clear"];
export const aiCommand = {name:"edge-ai",description:"Manage private AI provider configurations and preferences",options:[
  {name:"action",description:"Choose an AI configuration or preference action",type:3,required:true,choices:actions.map(value=>({name:value,value}))},
  {name:"name",description:"Saved configuration name (for test, select, remove)",type:3,min_length:1,max_length:32}
]};
export const setupModal = () => ({ type:9,data:{custom_id:"edge-ai-setup-v1",title:"Set up private AI provider",components:[
  field("name","Configuration name",32),
  field("provider","Provider",12,"groq, openai, anthropic or gemini"),
  field("model","Provider model ID",100),
  field("key","Dedicated disposable API key",512,"Discord handles this input; use a limited key.")
]} });
function field(id,label,max_length,description) {
  return {type:18,label,...(description?{description}:{}),component:{type:4,custom_id:id,style:1,min_length:1,max_length,required:true}};
}
const opt = (i,n)=>i.data?.options?.find(o=>o.name===n)?.value;
const validName = s=>typeof s==="string" && /^[a-z0-9][a-z0-9 _-]{0,31}$/i.test(s.trim());
const nameKey = s=>s.trim().toLowerCase();
const pref = (db,user)=>db.prepare("SELECT * FROM edge_ai_preferences WHERE user_id=?").bind(user).first();
const defaultPref = {mode:"fallback",default_id:null,history_enabled:0,history_json:"[]",revision:0};
const configByName = (db,user,name)=>db.prepare("SELECT * FROM edge_ai_configs WHERE user_id=? AND name=?").bind(user,name).first();
async function ensurePref(db,user) {
  await db.prepare("INSERT OR IGNORE INTO edge_ai_preferences(user_id) VALUES (?)").bind(user).run();
}
async function once(db,user,id) {
  const result=await db.prepare("INSERT OR IGNORE INTO edge_ai_action_receipts(id,user_id) VALUES (?,?)").bind(id,user).run();
  return result.meta.changes===1;
}
export async function saveAiModal(interaction,env,user) {
  const values=Object.fromEntries((interaction.data.components ?? []).flatMap(c=>c.component?[c.component]:(c.components??[])).map(c=>[c.custom_id,c.value]));
  const {name,provider,model,key}=values;
  if (!validName(name)||typeof provider!=="string"||!Object.hasOwn(endpoints,provider.trim().toLowerCase())||
      typeof model!=="string"||!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/.test(model.trim())||
      typeof key!=="string"||!/^\S{8,512}$/.test(key.trim())) return "Invalid configuration. Check name, provider, model and key.";
  const row={id:interaction.id,user_id:user,name:nameKey(name),provider:provider.trim().toLowerCase(),model:model.trim()};
  let sealed;
  try { sealed=await sealKey(env,row,key.trim()); } catch { return "AI key encryption is not configured. Ask the administrator to set AI_ENCRYPTION_KEY."; }
  if (!await once(env.DB,user,interaction.id)) return "Request already processed.";
  const result=await env.DB.prepare(`INSERT OR IGNORE INTO edge_ai_configs(id,user_id,name,provider,model,sealed_key)
    SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM edge_ai_configs WHERE user_id=?)<5`)
    .bind(row.id,user,row.name,row.provider,row.model,sealed,user).run();
  return result.meta.changes ? `Saved ${row.name} (${row.provider}) pending validation. Run /edge-ai action:test name:${row.name}.` : "Configuration already exists or five-configuration limit reached.";
}
export async function aiStatus(env,user) {
  const p=await pref(env.DB,user)??defaultPref;
  if(p.mode==="off") return "disabled";
  if(p.mode==="selected") {
    const row=await env.DB.prepare("SELECT name, validated FROM edge_ai_configs WHERE id=? AND user_id=?").bind(p.default_id,user).first();
    return row?.validated ? "configured ("+row.name+")" : "selected configuration unavailable";
  }
  return env.GROQ_API_KEY && env.GROQ_MODEL ? "configured (Groq fallback)" : "not configured";
}
export async function manageAi(i,env,user,request,now) {
  const db=env.DB, action=opt(i,"action"), name=opt(i,"name");
  if (!actions.includes(action)) return "Choose an AI action.";
  if (action==="list") {
    const {results}=await db.prepare("SELECT id,name,provider,model,validated FROM edge_ai_configs WHERE user_id=? ORDER BY name").bind(user).all();
    const p=await pref(db,user)??defaultPref;
    return ["AI mode: "+p.mode+"; history: "+(p.history_enabled?"on":"off"),
      ...results.map(r=>`${r.name}: ${r.provider}/${r.model} — ${r.validated?"validated":"pending"}${r.id===p.default_id?" (selected)":""}`),
      ...(results.length?[]:["No saved configurations. Use /edge-ai action:setup."])].join("\n");
  }
  if (["test","select","remove"].includes(action)) {
    if (!validName(name)) return "Enter a saved configuration name.";
    const row=await configByName(db,user,nameKey(name));
    if (!row) return "Configuration not found.";
    if(action==="test") {
      let key;
      try { key=await openKey(env,row); }
      catch { return "Connection test failed: cannot decrypt saved API key. Check that AI_ENCRYPTION_KEY is unchanged; if it was replaced, remove and recreate the configuration. No provider request was sent."; }
      const reservation=await reserveAiRequest(db,i.id,user,now,aiDailyLimit(env));
      if(!reservation.ok) return reservation.error;
      try {
        await providerAnswer(row,key,[{role:"user",content:"What is 2 + 2 in JavaScript? Reply with just the number."}],request,512);
      } catch (error) { return "Connection test failed ("+row.provider+"): "+safeProviderFailure(error); }
      try {
        const result=await db.prepare("UPDATE edge_ai_configs SET validated=1 WHERE id=? AND user_id=?").bind(row.id,user).run();
        return result.meta.changes?"Connection test passed. Select this configuration to use it.":"Configuration was removed.";
      } catch { return "Provider connection succeeded, but saving validation status failed. Check the D1 database."; }
    }
    if(action==="select" && !row.validated) return "Connection test required before selection.";
    if(!await once(db,user,i.id)) return "Request already processed.";
    await ensurePref(db,user);
    if(action==="remove") {
      // Clear history if removing the selected config; do not silently fall back.
      await db.prepare("UPDATE edge_ai_preferences SET mode='off',default_id=NULL,history_json='[]',revision=revision+1 WHERE user_id=? AND default_id=?").bind(user,row.id).run();
      await db.prepare("DELETE FROM edge_ai_configs WHERE id=? AND user_id=?").bind(row.id,user).run();
      return "Configuration removed. Revoke its key at the provider if no longer needed.";
    }
    const result=await db.prepare(`UPDATE edge_ai_preferences SET mode='selected',default_id=?,history_json='[]',revision=revision+1
      WHERE user_id=? AND EXISTS(SELECT 1 FROM edge_ai_configs WHERE id=? AND user_id=? AND validated=1)`)
      .bind(row.id,user,row.id,user).run();
    return result.meta.changes?"Selected "+row.name+".":"Configuration unavailable.";
  }
  if(action==="setup") return "Use the configuration form.";
  if(!await once(db,user,i.id)) return "Request already processed.";
  await ensurePref(db,user);
  if(action==="disable") await db.prepare("UPDATE edge_ai_preferences SET mode='off',history_json='[]',revision=revision+1 WHERE user_id=?").bind(user).run();
  else if(action==="enable") await db.prepare("UPDATE edge_ai_preferences SET mode=CASE WHEN default_id IS NULL THEN 'fallback' ELSE 'selected' END,history_json='[]',revision=revision+1 WHERE user_id=?").bind(user).run();
  else if(action==="fallback") await db.prepare("UPDATE edge_ai_preferences SET mode='fallback',default_id=NULL,history_json='[]',revision=revision+1 WHERE user_id=?").bind(user).run();
  else if(action==="history-on") await db.prepare("UPDATE edge_ai_preferences SET history_enabled=1,history_json='[]',revision=revision+1 WHERE user_id=?").bind(user).run();
  else if(action==="history-off") await db.prepare("UPDATE edge_ai_preferences SET history_enabled=0,history_json='[]',revision=revision+1 WHERE user_id=?").bind(user).run();
  else if(action==="history-clear") await db.prepare("UPDATE edge_ai_preferences SET history_json='[]',revision=revision+1 WHERE user_id=?").bind(user).run();
  return action==="history-on"?"History enabled (last 3 exchanges stored in D1 and sent to the selected provider). Avoid sensitive information.":"AI preferences updated: "+action+".";
}
export async function askConfigured(i,env,user,request,now) {
  const question=opt(i,"question");
  if(typeof question!=="string"||!question.trim()||question.length>500) return "Enter a coding question of 1–500 characters.";
  const p=await pref(env.DB,user)??defaultPref;
  if(p.mode==="off") return "AI is disabled. Use /edge-ai action:enable.";
  let config,key;
  if(p.mode==="selected") {
    config=await env.DB.prepare("SELECT * FROM edge_ai_configs WHERE id=? AND user_id=? AND validated=1").bind(p.default_id,user).first();
    if(!config) return "Selected configuration unavailable. Select a validated configuration or explicitly choose fallback.";
    try {key=await openKey(env,config);} catch {return "Cannot decrypt selected provider key.";}
  } else {
    config={provider:"groq",model:env.GROQ_MODEL};
    key=env.GROQ_API_KEY;
    if(!key||!config.model) return "The optional Groq test key/model is not configured.";
  }
  const reservation=await reserveAiRequest(env.DB,i.id,user,now,aiDailyLimit(env));
  if(!reservation.ok) return reservation.error;
  const history=p.history_enabled?JSON.parse(p.history_json).slice(-6):[];
  const messages=[...history,{role:"user",content:question.trim()}];
  let answer;
  try { answer=await providerAnswer(config,key,messages,request); } catch (error) {return "AI provider request failed: "+safeProviderFailure(error);}
  if(p.history_enabled) {
    // CAS prevents in-flight replies restoring cleared history or crossing provider switches.
    const turns=JSON.stringify([...messages,{role:"assistant",content:answer}].slice(-6));
    await env.DB.prepare("UPDATE edge_ai_preferences SET history_json=?,revision=revision+1 WHERE user_id=? AND revision=? AND history_enabled=1")
      .bind(turns,user,p.revision).run();
  }
  return answer;
}

// Structured learning requests use the same provider, credentials and daily
// reservation budget as /edge-ask, but never read or modify conversation memory.
export async function learningAi(env,user,id,now,prompt,request) {
  const p=await pref(env.DB,user)??defaultPref;
  if(p.mode==="off") return {error:"AI is disabled. Use /edge-ai action:enable."};
  let config,key;
  if(p.mode==="selected"){
    config=await env.DB.prepare("SELECT * FROM edge_ai_configs WHERE id=? AND user_id=? AND validated=1").bind(p.default_id,user).first();
    if(!config) return {error:"Select a validated AI configuration first."};
    try {key=await openKey(env,config);} catch {return {error:"Cannot decrypt selected provider key."};}
  }else{
    config={provider:"groq",model:env.GROQ_MODEL};key=env.GROQ_API_KEY;
    if(!key||!config.model) return {error:"Configure an AI provider first."};
  }
  const reservation=await reserveAiRequest(env.DB,id,user,now,aiDailyLimit(env));
  if(!reservation.ok) return {error:reservation.error};
  try {return {text:await providerAnswer(config,key,[{role:"user",content:prompt}],request,1600,6000)};}
  catch(error){return {error:"Learning AI request failed: "+safeProviderFailure(error)};}
}
