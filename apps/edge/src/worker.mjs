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
    case "edge-daily": return manageDaily(interaction,env,user);
    case "edge-ai": return manageAi(interaction, env, user, request, now);
    case "edge-status": {
      const row = await env.DB.prepare("SELECT last_tick FROM edge_scheduler WHERE id = 1").first();
      const usage=await aiUsage(env.DB,user,now,aiDailyLimit(env));
      return `D1: reachable. Last scheduled tick: ${row ? discordTime(row.last_tick) : "not observed yet"}. AI: ${await aiStatus(env,user)}. Daily AI usage: ${usage.used}/${usage.limit}; ${usage.remaining} remaining; resets ${discordTime(usage.reset)}. This staging Worker does not access production TARS data.`;
    }
    case "edge-ask": return askConfigured(interaction, env, user, request, now);
    case "edge-reminder": {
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
      if (![2,5].includes(interaction?.type) || !snowflake(interaction.id) || !snowflake(interaction.application_id)) return json({ error: "Unsupported interaction" }, 400);
      const user = interaction.member?.user?.id;
      if (!snowflake(env.TEST_USER_ID) || !snowflake(env.TEST_GUILD_ID) || !snowflake(env.DISCORD_APPLICATION_ID) ||
          user !== env.TEST_USER_ID || interaction.guild_id !== env.TEST_GUILD_ID || interaction.application_id !== env.DISCORD_APPLICATION_ID) {
        return reply("This staging Worker is restricted to its configured test account and server.");
      }
      if (interaction.type === 2 && interaction.data?.name === "edge-ai" && option(interaction,"action")==="setup") return json(setupModal());
      if (interaction.type === 2 && interaction.data?.name === "edge-ping") return reply("Pong! TARS Edge responded over HTTPS, without a persistent Discord Gateway.");
      if (interaction.type === 5 ? interaction.data?.custom_id !== "edge-ai-setup-v1" : !profileNames.has(interaction.data?.name) && !learningNames.has(interaction.data?.name) && !revisionNames.has(interaction.data?.name) && !["edge-daily","edge-status", "edge-ask", "edge-reminder", "edge-ai"].includes(interaction.data?.name)) return reply("Unknown experimental command.");
      if (typeof interaction.token !== "string" || !interaction.token || !env.DB) return reply("Experiment configuration is incomplete.");
      // Acknowledge immediately; network / database work is done after the response.
      ctx.waitUntil((async () => {
        let content;
        try { content = await dispatch(interaction, env, user, request, now); }
        catch { content = "The experimental request failed. Check the Worker dashboard and configuration."; }
        try { await editOriginal(interaction, content, request); }
        catch { console.warn("[TARS Edge] Deferred reply failed."); }
      })());
      return defer();
    },
    async scheduled(_controller, env) {
      if (!env.DB || !snowflake(env.TEST_USER_ID)) return;
      // The only recipient allowed is the configured tester. Cron never sends to guild members.
      const time=clock();
      await schedulerTick(env.DB, env.TEST_USER_ID, user => sendReminder(user, env.DISCORD_BOT_TOKEN, request), time);
      await dailyTick(env.DB, env.TEST_USER_ID, (user,content)=>sendReminder(user,env.DISCORD_BOT_TOKEN,request,content),time);
    }
  };
}

export default createWorker();
