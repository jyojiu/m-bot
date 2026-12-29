import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });

import { Collection, REST, Routes } from "discord.js";

import * as commands from "./commands/index.js";
import { Command } from "./types/index.js";


const token = process.env.DISCORD_TOKEN || '';
const clientId = process.env.DISCORD_CLIENT_ID || '';
const guildId = process.env.DISCORD_GUILD_ID || '';

if (!token || !clientId || !guildId) {
    throw new Error("Missing Discord environment variables.");
}


async function deployCommands() {
    const rest = new REST({ version: "10" }).setToken(token);
    const commandCollection = new Collection<string, Command>();

    for (const command of Object.values(commands)) {
        commandCollection.set(command.data.name, command);
    }
    await rest.put(
        Routes.applicationGuildCommands(clientId, guildId),
        {
            body: commandCollection.map(command => command.data.toJSON())
        }
    );

    console.log("Successfully deployed all slash commands.");
}

deployCommands().catch(() => {
    console.error("Discord command registration failed. Check application/token/guild settings and bot permissions.");
    process.exitCode = 1;
});