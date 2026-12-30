import {leetcodeApiBase,syncLeetCode} from "./leetcode.mjs";
import { dispatchCommunity, finalizeDue } from "./community.mjs";
import { dispatchPlatform, logSolve, syncCodeforces } from "./platforms.mjs";
import { progressionView } from "./progression.mjs";
import { dispatchSheet } from "./sheets.mjs";
import { upgradeView, fallbackView } from "./discord-v2.mjs";
import { homeView, renderUi, routeButton, routeModal } from "./ui.mjs";
import { dispatchRevision, revisionCommands } from "./revision.mjs";
import { manageDaily, dailyTick } from "./daily.mjs";
import { dispatchLearning, learningCommands } from "./learning.mjs";
import { aiStatus, askConfigured, manageAi, setupModal, saveAiModal } from "./ai.mjs";
import { dispatchProfile, profileCommands } from "./profile.mjs";
import { verifyDiscordRequest, snowflake, json, reply, defer, editOriginal, sendReminder } from "./discord.mjs";
import { aiDailyLimit, aiUsage, setReminder, getReminder, cancelReminder, schedulerTick } from "./store.mjs";

const option = (interaction, name) => interaction.data?.options?.find(o => o.name === name)?.value;
const discordTime = ms => `<t:${Math.floor(ms / 1000)}:R>`;
const profileNames = new Set(profileCommands.map(command => command.name));
const learningNames=new Set(learningCommands.map(c=>c.name));
const revisionNames=new Set(revisionCommands.map(c=>c.name));
const MAX_BODY = 32 * 1024;
// Explicitly invited staging testers only; the primary tester remains required.
// The allowlist is capped and never inferred from guild membership or input.
const extraTesters=env=>typeof env.TEST_ADDITIONAL_USER_IDS==="string"
  ? env.TEST_ADDITIONAL_USER_IDS.split(",").map(x=>x.trim()).filter(snowflake).slice(0,10) : [];

// Cap the signed request body before buffering it.
async function readBody(request) {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

async function dispatch(interaction, env, user, request, now) {
  if (profileNames.has(interaction.data.name)) return dispatchProfile(interaction, env, user, now);
  if (interaction.type === 5) return saveAiModal(interaction, env, user);
  if (learningNames.has(interaction.data.name)) return dispatchLearning(interaction,env,user,request,now);
  if(revisionNames.has(interaction.data.name)) return dispatchRevision(interaction,env,user,request,now);
  switch (interaction.data.name) {
    case "edge-daily": return user===env.TEST_USER_ID?manageDaily(interaction,env,user):"Daily reminder delivery is limited to the primary staging tester.";
    case "edge-ai": return manageAi(interaction, env, user, request, now);
    case "edge-status": {
      const row = await env.DB.prepare("SELECT last_tick FROM edge_scheduler WHERE id = 1").first();
      const usage=await aiUsage(env.DB,user,now,aiDailyLimit(env));
      return `D1: reachable. Last scheduled tick: ${row ? discordTime(row.last_tick) : "not observed yet"}. AI: ${await aiStatus(env,user)}. Daily AI usage: ${usage.used}/${usage.limit}; ${usage.remaining} remaining; resets ${discordTime(usage.reset)}. This staging Worker does not access production TARS data.`;
    }
    case "edge-ask": return askConfigured(interaction, env, user, request, now);
    case "edge-reminder": {
      if(user!==env.TEST_USER_ID)return "Test reminder delivery is limited to the primary staging tester.";
      const action = option(interaction, "action");
      if (action === "status") {
        const row = await getReminder(env.DB, user);
        return row ? `Latest reminder: ${row.status}; scheduled for ${discordTime(row.due_at)}.` : "No test reminder yet.";
      }
      if (action === "cancel") return await cancelReminder(env.DB, interaction.id, user, now) ? "Pending reminder cancelled." : "No pending reminder to cancel.";
      const minutes = option(interaction, "minutes") ?? 2;
      if (action !== "set" || !Number.isInteger(minutes) || minutes < 1 || minutes > 30) return "Choose a valid reminder action and delay (1–30 minutes).";
      if (!env.DISCORD_BOT_TOKEN) return "The dedicated test bot token is not configured.";
      const due = await setReminder(env.DB, interaction.id, user, minutes, now);
      return due ? `Test DM scheduled for ${discordTime(due)} (the scheduler checks once per minute). Use /edge-reminder action:Cancel to cancel.` : "You already have an active reminder or this interaction was processed.";
    }
    default: return "Unknown experimental command.";
  }
}

export function createWorker(request = fetch, clock = Date.now) {
  return {
    async fetch(incoming, env, ctx) {
      const path = new URL(incoming.url).pathname;
      if (path === "/health" && incoming.method === "GET") return json({ status: "ok", service: "tars-edge-migration" });
      if (path !== "/interactions") return json({ error: "Not found" }, 404);
      if (incoming.method !== "POST") return json({ error: "Method not allowed" }, 405);
      let body;
      try { body = await readBody(incoming); } catch { return json({ error: "Invalid body" }, 400); }
      if (!body) return json({ error: "Payload too large" }, 413);
      const now = clock();
      if (!await verifyDiscordRequest(incoming, body, env.DISCORD_PUBLIC_KEY, now)) return json({ error: "Invalid signature" }, 401);
      let interaction;
      try { interaction = JSON.parse(new TextDecoder().decode(body)); } catch { return json({ error: "Invalid JSON" }, 400); }
      // Discord's endpoint verification PING does not require a guild/user.
      if (interaction?.type === 1) return json({ type: 1 });
      if (![2,3,5].includes(interaction?.type) || !snowflake(interaction.id) || !snowflake(interaction.application_id)) return json({ error: "Unsupported interaction" }, 400);
      const user = interaction.member?.user?.id;
      if (!snowflake(env.TEST_USER_ID) || !snowflake(env.TEST_GUILD_ID) || !snowflake(env.DISCORD_APPLICATION_ID) ||
          (user !== env.TEST_USER_ID && !extraTesters(env).includes(user)) || interaction.guild_id !== env.TEST_GUILD_ID || interaction.application_id !== env.DISCORD_APPLICATION_ID) {
        return reply("This staging Worker is restricted to its configured test account and server.");
      }
      let effective=interaction;
      let navigation=false;
      if(interaction.type===3){
        const route=routeButton(interaction);
        if(!route)return reply("This control is no longer available. Open /edge-home.");
        if(route.modal)return json(route.modal);
        effective={...interaction,type:2,data:route.command};navigation=true;
      }else if(interaction.type===5&&interaction.data?.custom_id!=="edge-ai-setup-v1"){
        const command=routeModal(interaction);
        if(!command)return reply("This form is no longer available. Open /edge-home.");
        effective={...interaction,type:2,data:command};
      }
      if (effective.type === 2 && effective.data?.name === "edge-ai" && option(effective,"action")==="setup") return json(setupModal());
      if (effective.type === 2 && effective.data?.name === "edge-ping") return json({type:4,data:{...renderUi(effective,"Pong! TARS Edge responded over HTTPS, without a persistent Discord Gateway."),flags:64}});
      if (effective.type === 5 ? effective.data?.custom_id !== "edge-ai-setup-v1" : !profileNames.has(effective.data?.name) && !learningNames.has(effective.data?.name) && !revisionNames.has(effective.data?.name) && !["edge-home","edge-community","edge-sheet","edge-platform","edge-solve","edge-rank","edge-daily","edge-status","edge-ask","edge-reminder","edge-ai"].includes(effective.data?.name)) return reply("Unknown experimental command.");
      if (typeof interaction.token !== "string" || !interaction.token || !env.DB) return reply("Experiment configuration is incomplete.");
      ctx.waitUntil((async () => {
        let content;
        const uiInteraction=effective.type===5?{...effective,data:{name:"edge-ai"}}:effective;
        try {
          content=effective.data?.name==="edge-home"?await homeView(env,user,now):effective.data?.name==="edge-community"?await dispatchCommunity(effective,env,user,now):effective.data?.name==="edge-sheet"?await dispatchSheet(effective,env,user,now,request):effective.data?.name==="edge-platform"?await dispatchPlatform(effective,env,user,request,now):effective.data?.name==="edge-solve"?await logSolve(effective,env,user,now):effective.data?.name==="edge-rank"?await progressionView(effective,env,user,now):renderUi(uiInteraction,await dispatch(effective,env,user,request,now));
        } catch (error) {
          const schema=/no such (table|column)/i.test(String(error?.message));
          console.warn("[TARS Edge] Request failed:",effective.data?.name??"modal",schema?"missing schema":"request error");
          content=renderUi(uiInteraction,schema?"Database schema is out of date. Apply pending D1 migrations and try again.":"The experimental request failed. Check the Worker dashboard and configuration.");
        }
        const view=upgradeView(content);
        try { await editOriginal(interaction, view, request); }
        catch (error) {
          // Invalid rich components must not leave Discord displaying "thinking".
          // Only retry a rejected payload, not the domain action or ambiguous sends.
          console.warn("[TARS Edge] Deferred reply failed:",effective.data?.name??"modal",Number.isInteger(error?.status)?error.status:"network");
          if(error?.status===400){
            try { await editOriginal(interaction, fallbackView(view), request); }
            catch { console.warn("[TARS Edge] Simplified reply failed."); }
          }
        }
      })());
      // Button navigation edits its original private message; slash commands and
      // submitted forms get a fresh private reply. No public UI data is exposed.
      return navigation?json({type:6}):defer();
    },
    async scheduled(_controller, env) {
      if (!env.DB || !snowflake(env.TEST_USER_ID)) return;
      // The only recipient allowed is the configured tester. Cron never sends to guild members.
      const time=clock();
      await schedulerTick(env.DB, env.TEST_USER_ID, user => sendReminder(user, env.DISCORD_BOT_TOKEN, request), time);
      await dailyTick(env.DB, env.TEST_USER_ID, (user,content)=>sendReminder(user,env.DISCORD_BOT_TOKEN,request,content),time);
      // At most one real public API sync per tick. The durable per-account
      // cooldown rotates through explicitly invited testers over successive ticks.
      let cfCalled=false;
      for(const tester of new Set([env.TEST_USER_ID,...extraTesters(env)])){
        const result=await syncCodeforces(env.DB,tester,request,time,{automatic:true});
        if(result.status==="ok"||result.status==="failed"){cfCalled=true;break;}
      }
      if(!cfCalled&&leetcodeApiBase(env))for(const tester of new Set([env.TEST_USER_ID,...extraTesters(env)])){
        const result=await syncLeetCode(env.DB,tester,env,request,time,{automatic:true});
        if(result.status==="ok"||result.status==="failed")break;
      }
      if(snowflake(env.TEST_GUILD_ID))await finalizeDue(env.DB,env.TEST_GUILD_ID,time);
    }
  };
}

export default createWorker();
