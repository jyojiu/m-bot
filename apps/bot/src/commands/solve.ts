import { SlashCommandBuilder, MessageFlags } from "discord.js";
import type { Command } from "../types/index.js";
import { codingTracker } from "../services/coding-tracker.service.js";
import { getAIErrorMessage } from "../utils/index.js";
const solve: Command = {
  data: new SlashCommandBuilder().setName("solve").setDescription("Record solved problems and personal coding points.")
    .addSubcommand(s=>s.setName("log").setDescription("Self-report a solved problem from any platform.")
      .addStringOption(o=>o.setName("url").setDescription("Direct HTTPS problem link").setRequired(true).setMaxLength(500)))
    .addSubcommand(s=>s.setName("import").setDescription("Bulk self-report up to 50 solved problem links.")
      .addStringOption(o=>o.setName("links").setDescription("Whitespace-separated direct HTTPS problem URLs").setRequired(true).setMaxLength(4000)))
    .addSubcommand(s=>s.setName("points").setDescription("View personal problem-solving points.")),
  async execute(interaction) {
    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    try {
      if(interaction.options.getSubcommand()==="log") {
        const added=await codingTracker.log(interaction.user.id,interaction.options.getString("url",true));
        await interaction.editReply(added?"Logged once: +5 self-reported points. All followed sheets containing this problem are updated.":"Already recorded; no duplicate points.");
      } else if(interaction.options.getSubcommand()==="import") {
        const count=await codingTracker.bulkLog(interaction.user.id,interaction.options.getString("links",true));
        await interaction.editReply(`Recorded ${count} new unique self-reported solves (+${count*5} points).`);
      } else {
        const points=await codingTracker.points(interaction.user.id);
        await interaction.editReply(`**Coding points: ${points.points}**\n${points.confirmed} public-profile accepted problems × 10\n${points.reported} self-reported problems × 5\nPublic profile ownership is not verified; these are personal points.`);
      }
    } catch(error){await interaction.editReply({content:getAIErrorMessage(error),allowedMentions:{parse:[]}});}
  }
};
export default solve;
