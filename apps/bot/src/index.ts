import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });

import {
  Client,
  Events,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder
} from "discord.js";

const token = process.env.DISCORD_TOKEN || '';
const clientId = process.env.DISCORD_CLIENT_ID || '';
const guildId = process.env.DISCORD_GUILD_ID || '';

if (!token || !clientId || !guildId) {
  throw new Error("Missing Discord environment variables.");
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const commands = [
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check whether TARS is online.")
];

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(token);

  await rest.put(
    Routes.applicationGuildCommands(clientId, guildId),
    {
      body: commands.map(command => command.toJSON())
    }
  );

  console.log("Slash commands registered successfully.");
}

client.once(Events.ClientReady, (readyClient) => {
  console.log(`TARS is online as ${readyClient.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "ping") {
    await interaction.reply({
      content: "Pong! 🏓 TARS is online and ready.",
      ephemeral: true
    });
  }
});

async function startBot() {
  try {
    await registerCommands();
    await client.login(token);
  } catch (error) {
    console.error("Failed to start TARS:", error);
    process.exitCode = 1;
  }
}

startBot();