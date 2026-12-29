import { SlashCommandBuilder, MessageFlags } from "discord.js";
import type { Command } from "../types/index.js";
import { codingTracker } from "../services/coding-tracker.service.js";
import { getAIErrorMessage } from "../utils/index.js";
const platform: Command = {
  data:new SlashCommandBuilder().setName("platform").setDescription("Link public coding profiles and sync supported submissions.")
    .addSubcommand(s=>s.setName("link").setDescription("Associate a public username (not proof of ownership).")
      .addStringOption(o=>o.setName("platform").setDescription("Platform").setRequired(true).addChoices({name:"Codeforces",value:"codeforces"},{name:"LeetCode",value:"leetcode"}))
      .addStringOption(o=>o.setName("handle").setDescription("Public username").setRequired(true).setMaxLength(50)))
    .addSubcommand(s=>s.setName("accounts").setDescription("View linked profiles."))
    .addSubcommand(s=>s.setName("sync").setDescription("Import accepted submissions from a Codeforces public profile.")
      .addIntegerOption(o=>o.setName("page").setDescription("Page of 100 submissions, newest first").setMinValue(1).setMaxValue(1000))),
  async execute(interaction){
    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    try{
      const action=interaction.options.getSubcommand(),user=interaction.user.id;
      if(action==="link"){await codingTracker.link(user,interaction.options.getString("platform",true),interaction.options.getString("handle",true));await interaction.editReply("Public handle linked. Codeforces supports API sync; LeetCode completions currently use /solve log.");}
      else if(action==="accounts"){const items=await codingTracker.accounts(user);await interaction.editReply({content:items.map(a=>`${a.platform}: ${a.platform==="codeforces"?"https://codeforces.com/profile/":"https://leetcode.com/u/"}${encodeURIComponent(a.handle)}`).join("\n")||"No linked platforms.",allowedMentions:{parse:[]}});}
      else{const n=await codingTracker.syncCodeforces(user,interaction.options.getInteger("page")??1);await interaction.editReply(`Processed ${n} distinct accepted problems. Existing entries were upgraded without duplicate points. Public handle ownership is not verified.`);}
    }catch(error){await interaction.editReply({content:getAIErrorMessage(error),allowedMentions:{parse:[]}});}
  }
};
export default platform;
