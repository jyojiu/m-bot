import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import type { Command } from "../types/index.js";
import { progressService } from "../services/progress.service.js";
import { getAIErrorMessage } from "../utils/index.js";
import { ACTIVITY_LOOKBACK_DAYS } from "../utils/progress.utils.js";

const progress: Command = {
  data: new SlashCommandBuilder().setName("progress").setDescription("View personal XP, level and learning activity."),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const stats = await progressService.get(interaction.user.id);
      const embed = new EmbedBuilder().setColor(0x5865F2).setTitle("Your learning progress")
        .addFields(
          { name: "Level", value: String(stats.level), inline: true },
          { name: "Learning XP", value: `${stats.xp} · ${stats.nextLevelIn} to next level`, inline: true },
          { name: "Current streak", value: `${stats.streak}${stats.streak === ACTIVITY_LOOKBACK_DAYS ? "+" : ""} days`, inline: true },
          { name: "Assessments completed", value: String(stats.assessments), inline: true },
          { name: "Roadmap milestones done", value: String(stats.milestones), inline: true },
          { name: "Coding exercises reviewed", value: String(stats.exercises), inline: true })
        .setDescription(stats.todayActive ? "You've recorded learning activity today." : "Complete an assessment, milestone or coding review to record today's activity.")
        .setFooter({ text: "XP: 20 per completed assessment, 10 per milestone, 10 per distinct reviewed challenge. Streak uses your configured timezone." });
      await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
    } catch (error) {
      await interaction.editReply({ content: getAIErrorMessage(error), allowedMentions: { parse: [] } });
    }
  }
};
export default progress;
