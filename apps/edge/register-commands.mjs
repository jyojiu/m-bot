import { existsSync } from "node:fs";
import { commands } from "./src/commands.mjs";
import { snowflake } from "./src/discord.mjs";

// Run locally from this directory, never in the Worker or CI.
if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");
const { DISCORD_APPLICATION_ID: app, DISCORD_BOT_TOKEN: token, TEST_GUILD_ID: guild } = process.env;

async function register() {
  if (process.env.CONFIRM_DEDICATED_TEST_APP !== "YES") throw new Error("Set CONFIRM_DEDICATED_TEST_APP=YES only after verifying you are using a separate test application.");
  if (!snowflake(app) || !snowflake(guild) || !token) throw new Error("Set the test application ID, token and guild ID in .dev.vars.");
  const headers = { Authorization: `Bot ${token}`, "Content-Type": "application/json" };
  const owner = await fetch("https://discord.com/api/v10/oauth2/applications/@me", { headers, signal: AbortSignal.timeout(10000) });
  if (!owner.ok || (await owner.json()).id !== app) throw new Error("Bot token does not match the configured test application.");
  for (const command of commands) {
    // POST upserts one guild command; never bulk-replace or delete the guild's commands.
    const response = await fetch(`https://discord.com/api/v10/applications/${app}/guilds/${guild}/commands`, {
      method: "POST", headers, body: JSON.stringify({ ...command, type: 1 }), signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Registration failed for ${command.name} (HTTP ${response.status}).`);
    console.log(`Registered /${command.name}`);
  }
}
register().catch(error => {
  // Never log raw provider responses, request URLs, tokens or headers.
  console.error(error instanceof Error ? error.message : "Command registration failed.");
  process.exitCode = 1;
});
