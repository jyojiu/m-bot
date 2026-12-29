import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });
import { startReminderWorker } from "./workers/reminder.worker.js";
import { getPrisma } from "@m-bot/database";

import {
  Client,
  Collection,
  Events,
  GatewayIntentBits
} from "discord.js";
import { Command } from "./types/index.js";
import * as commands from "./commands/index.js";
import { registerInteractionEvent, registerReadyEvent } from "./events/index.js";

const token = process.env.DISCORD_TOKEN || '';
const clientId = process.env.DISCORD_CLIENT_ID || '';
const guildId = process.env.DISCORD_GUILD_ID || '';

if (!token || !clientId || !guildId) {
  throw new Error("Missing Discord environment variables.");
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const commandCollection = new Collection<string, Command>();

for (const command of Object.values(commands)) {
  commandCollection.set(command.data.name, command);
}

async function connectDatabase(): Promise<void> {
  try {
    await getPrisma().$connect();

    console.log("PostgreSQL connected successfully.");
  } catch (error) {
    console.error("Database connection failed. Check DATABASE_URL, connectivity and the CA certificate.");
    throw error;
  }
}

registerReadyEvent(client);
registerInteractionEvent(client, commandCollection);


// Register shutdown before login or worker initialization so a panel stop is
// handled even when Redis is unavailable. A bounded timeout prevents a hung stop.
let closeWorker: (() => Promise<void>) | undefined;
let stopping = false;
async function shutdown(): Promise<void> {
  if (stopping) return;
  stopping = true;
  const deadline = setTimeout(() => process.exit(1), 12_000);
  try {
    await closeWorker?.();
    client.destroy();
    await getPrisma().$disconnect();
    console.info("TARS stopped.");
    process.exitCode = 0;
  } catch {
    console.warn("TARS shutdown did not complete cleanly.");
    process.exitCode = 1;
  } finally {
    clearTimeout(deadline);
    process.exit(process.exitCode ?? 1);
  }
}
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => { void shutdown(); });
}

async function bootstrap(): Promise<void> {
  await connectDatabase();

  client.once(Events.ClientReady, () => {
    void startReminderWorker(client).then(async close => {
      if (!close) return;
      if (stopping) await close();
      else closeWorker = close;
    }).catch(() => console.warn("[Reminders] Worker startup failed."));
  });
  await client.login(token);
}

bootstrap().catch(() => {
  console.error("Failed to start TARS. Check the database and Discord settings.");
  process.exit(1);
});
