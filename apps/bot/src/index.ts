import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });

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

registerReadyEvent(client);
registerInteractionEvent(client, commandCollection);


client.login(token).catch(console.error);