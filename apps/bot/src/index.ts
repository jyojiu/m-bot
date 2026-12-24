import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });
import { getPrisma } from "@m-bot/database";

import {
  Client,
  Collection,
  Events,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder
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
    console.error("Database connection failed:", error);
    throw error;
  }
}

registerReadyEvent(client);
registerInteractionEvent(client, commandCollection);


async function bootstrap(): Promise<void> {
  await connectDatabase();

  await client.login(process.env.DISCORD_TOKEN);
}

bootstrap().catch((error) => {
  console.error("Failed to start TARS:", error);
  process.exit(1);
});