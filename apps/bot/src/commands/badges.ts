import { SlashCommandBuilder, MessageFlags, EmbedBuilder } from "discord.js";
import type { Command } from "../types/index.js";
import { progressService } from "../services/progress.service.js";
import { codingTracker } from "../services/coding-tracker.service.js";
import { badgesFor } from "../utils/badges.utils.js";
import { getAIErrorMessage } from "../utils/index.js";
const badges: Command = {
  data:new SlashCommandBuilder().setName("badges").setDescription("View your achievements and personal coding rewards."),
  async execute(interaction){
    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    try {
      const [progress,points]=await Promise.all([progressService.get(interaction.user.id),codingTracker.points(interaction.user.id)]);
      const items=badgesFor({...progress,...points});
      await interaction.editReply({embeds:[new EmbedBuilder().setTitle("Your achievements").setDescription(items.map(b=>`${b.obtained?"🏅":"🔒"} **${b.name}** — ${b.description}`).join("\n")).setFooter({text:`${points.points} personal coding points · ${progress.xp} learning XP. Badges reflect current recorded activity.`})],allowedMentions:{parse:[]}});
    }catch(error){await interaction.editReply({content:getAIErrorMessage(error),allowedMentions:{parse:[]}});}
  }
};
export default badges;
