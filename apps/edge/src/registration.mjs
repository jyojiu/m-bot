// Local registration only. Discord's rate limits are dynamic; never hardcode
// the rate or work around it by using a different token/IP.
import { snowflake } from "./discord.mjs";
import { commands } from "./commands.mjs";

const API = "https://discord.com/api/v10";
const MAX_ATTEMPTS = 4;
const MAX_WAIT_MS = 120_000;
function seconds(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function delayMs(value) {
  return Math.ceil(value * 1000) + 250; // small safety margin for fractional seconds
}
async function waitForLimit(value, sleep, log) {
  if (value === null) throw new Error("Discord rate limit has no valid retry delay. Wait before running registration again.");
  const ms = delayMs(value);
  if (ms > MAX_WAIT_MS) throw new Error(`Discord rate limit requires a wait of at least ${Math.ceil(value)} seconds. Retry later.`);
  log(`Discord rate limit: waiting ${(ms / 1000).toFixed(2)} seconds...`);
  await sleep(ms);
}
async function requestWithRetry(url, init, { request, sleep, log }) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const response = await request(url, { ...init, signal: AbortSignal.timeout(10000) });
    if (response.status !== 429) return response;
    const body = await response.json().catch(() => ({}));
    const delays = [seconds(response.headers.get("Retry-After")), seconds(body?.retry_after)].filter(v => v !== null);
    const delay = delays.length ? Math.max(...delays) : null;
    if (attempt === MAX_ATTEMPTS) {
      const hint = delay === null ? "Wait before retrying." : `Wait at least ${Math.ceil(delay)} seconds before retrying.`;
      throw new Error(`Discord is still rate limiting registration. ${hint}`);
    }
    await waitForLimit(delay, sleep, log);
  }
}
async function errorFor(response, label) {
  const body = await response.json().catch(() => ({}));
  // Log only the numeric Discord error code, not raw responses or credentials.
  const code = Number.isInteger(body?.code) ? `, Discord code ${body.code}` : "";
  return new Error(`${label} (HTTP ${response.status}${code}).`);
}

export async function registerCommands(env, {
  request = fetch, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), log = console.log,
  commandList = commands
} = {}) {
  const { DISCORD_APPLICATION_ID: app, DISCORD_BOT_TOKEN: token, TEST_GUILD_ID: guild } = env;
  if (env.CONFIRM_DEDICATED_TEST_APP !== "YES") throw new Error("Set CONFIRM_DEDICATED_TEST_APP=YES only after verifying you are using a separate test application.");
  if (!snowflake(app) || !snowflake(guild) || !token) throw new Error("Set the test application ID, token and guild ID in .dev.vars.");
  const headers = { Authorization: `Bot ${token}`, "Content-Type": "application/json" };
  const deps = { request, sleep, log };
  const owner = await requestWithRetry(`${API}/oauth2/applications/@me`, { headers }, deps);
  if (!owner.ok) throw await errorFor(owner, "Cannot verify bot token");
  if ((await owner.json()).id !== app) throw new Error("Bot token does not match the configured test application.");
  for (const [index, command] of commandList.entries()) {
    // POST upserts one guild command; never bulk-replace or delete other commands.
    const response = await requestWithRetry(`${API}/applications/${app}/guilds/${guild}/commands`, {
      method: "POST", headers, body: JSON.stringify({ ...command, type: 1 })
    }, deps);
    if (!response.ok) throw await errorFor(response, `Registration failed for ${command.name}`);
    await response.body?.cancel();
    log(`Registered /${command.name}`);
    // Avoid the next 429 when the successful response reports an exhausted bucket.
    if (index < commandList.length - 1 && response.headers.get("X-RateLimit-Remaining") === "0") {
      const reset = seconds(response.headers.get("X-RateLimit-Reset-After"));
      if (reset !== null) await waitForLimit(reset, sleep, log);
    }
  }
}
