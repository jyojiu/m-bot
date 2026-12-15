import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../types/index.js";

const Ask: Command = {
  data: new SlashCommandBuilder()
    .setName("ask")
    .setDescription("Ask TARS a programming question.")
    .addStringOption(option =>
      option
        .setName("question")
        .setDescription("What do you want to understand?")
        .setRequired(true)
    ),

  async execute(interaction) {
    const question = interaction.options.getString("question", true);

    await interaction.reply({
      content: `**Your question:** ${question}\n\n🧠 AI mentoring integration is coming next!`,
      ephemeral: true
    });
  }
};

export default Ask;