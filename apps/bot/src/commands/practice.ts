import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../types/index.js";

const Practice: Command = {
  data: new SlashCommandBuilder()
    .setName("practice")
    .setDescription("Start a coding practice session.")
    .addStringOption(option =>
      option
        .setName("topic")
        .setDescription("Choose a coding topic.")
        .setRequired(true)
        .addChoices(
          { name: "Arrays", value: "arrays" },
          { name: "Strings", value: "strings" },
          { name: "OOP", value: "oop" },
          { name: "SQL", value: "sql" },
          { name: "Data Structures", value: "data-structures" }
        )
    ),

  async execute(interaction) {
    const topic = interaction.options.getString("topic", true);

    await interaction.reply({
      content: `🎯 Your ${topic} practice session is being prepared!`,
      ephemeral: true
    });
  }
};

export default Practice;