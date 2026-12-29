import { dispatchProfile, profileCommands } from "./profile.mjs";
import { verifyDiscordRequest, snowflake, json, reply, defer, editOriginal, sendReminder } from "./discord.mjs";
import { reserveAiRequest, setReminder, getReminder, cancelReminder, schedulerTick } from "./store.mjs";

const option = (interaction, name) => interaction.data?.options?.find(o => o.name === name)?.value;
const discordTime = ms => `<t:${Math.floor(ms / 1000)}:R>`;
const profileNames = new Set(profileCommands.map(command => command.name));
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

export async function askGroq(env, question, request = fetch) {
  const response = await request("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.GROQ_MODEL, max_completion_tokens: 512,
      messages: [
        { role: "system", content: "You are TARS, a concise software engineering learning assistant. Answer coding questions only. Never ask for tokens, passwords or private data." },
        { role: "user", content: question }
      ]
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("AI provider failed");
  const content = (await response.json())?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("AI provider returned no answer");
  return content;
}

async function dispatch(interaction, env, user, request, now) {
  if (profileNames.has(interaction.data.name)) return dispatchProfile(interaction, env, user, now);
  switch (interaction.data.name) {
    case "edge-status": {
      const row = await env.DB.prepare("SELECT last_tick FROM edge_scheduler WHERE id = 1").first();
      return `D1: reachable. Last scheduled tick: ${row ? discordTime(row.last_tick) : "not observed yet"}. AI: ${env.GROQ_API_KEY && env.GROQ_MODEL ? "configured" : "not configured"}. This staging Worker does not access production TARS data.`;
    }
    case "edge-ask": {
      const question = option(interaction, "question");
      if (typeof question !== "string" || !question.trim() || question.length > 500) return "Enter a coding question of 1–500 characters.";
      if (!env.GROQ_API_KEY || !env.GROQ_MODEL) return "The optional Groq test key/model is not configured.";
      if (!await reserveAiRequest(env.DB, interaction.id, user, now)) return "Daily test limit reached, or this interaction was already processed.";
      // Only the explicitly submitted question is sent to Groq. No profiles or chat history.
      return await askGroq(env, question.trim(), request);
    }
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
      if (interaction?.type !== 2 || !snowflake(interaction.id) || !snowflake(interaction.application_id)) return json({ error: "Unsupported interaction" }, 400);
      const user = interaction.member?.user?.id;
      if (!snowflake(env.TEST_USER_ID) || !snowflake(env.TEST_GUILD_ID) || !snowflake(env.DISCORD_APPLICATION_ID) ||
          user !== env.TEST_USER_ID || interaction.guild_id !== env.TEST_GUILD_ID || interaction.application_id !== env.DISCORD_APPLICATION_ID) {
        return reply("This staging Worker is restricted to its configured test account and server.");
      }
      if (interaction.data?.name === "edge-ping") return reply("Pong! TARS Edge responded over HTTPS, without a persistent Discord Gateway.");
      if (!profileNames.has(interaction.data?.name) && !["edge-status", "edge-ask", "edge-reminder"].includes(interaction.data?.name)) return reply("Unknown experimental command.");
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
      await schedulerTick(env.DB, env.TEST_USER_ID, user => sendReminder(user, env.DISCORD_BOT_TOKEN, request), clock());
    }
  };
}

export default createWorker();
