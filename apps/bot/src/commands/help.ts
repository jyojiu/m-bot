import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../types/index.js";

const Help: Command = {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("See what TARS can help you with."),

  async execute(interaction) {
    await interaction.reply({
      content: [
        "**Hey! I'm TARS, your AI Developer Companion. 🤖**",
        "",
        "**Available commands:**",
        "`/ping` - Check whether I'm online.",
        "`/help` - Show available commands.",
        "`/ask` - Ask a programming question.",
        "`/practice` - Start coding practice.",
        "",
        "More intelligent mentoring features are coming soon!"
      ].join("\n"),
      ephemeral: true
    });
  }
};

export default Help;