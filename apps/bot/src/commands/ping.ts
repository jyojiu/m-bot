import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../types/index.js";

const Ping: Command = {
  data: new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check whether TARS is online."),

  async execute(interaction) {
    await interaction.reply({
      content: "Pong! 🏓 TARS is online and ready.",
      ephemeral: true
    });
  }
};

export default Ping;