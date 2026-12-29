import { SlashCommandBuilder, MessageFlags, PermissionFlagsBits, EmbedBuilder, escapeMarkdown } from "discord.js";
import type { Command } from "../types/index.js";
import { communityService } from "../services/community.service.js";
import { getAIErrorMessage } from "../utils/index.js";
import { solvePoints } from "../utils/problem-identity.utils.js";

const community:Command={
  data:new SlashCommandBuilder().setName("community").setDescription("Opt-in server coding challenges and leaderboards.")
    .addSubcommand(s=>s.setName("join").setDescription("Opt in to sharing username and coding counts in this server."))
    .addSubcommand(s=>s.setName("leave").setDescription("Opt out and remove your challenge entries in this server."))
    .addSubcommand(s=>s.setName("leaderboard").setDescription("View the server's opt-in informal rankings."))
    .addSubcommand(s=>s.setName("create_challenge").setDescription("Manage Server permission required: create a timed challenge.")
      .addStringOption(o=>o.setName("title").setDescription("Challenge title").setRequired(true).setMaxLength(100))
      .addIntegerOption(o=>o.setName("days").setDescription("Duration in days").setRequired(true).setMinValue(1).setMaxValue(30)))
    .addSubcommand(s=>s.setName("challenges").setDescription("List active server challenges."))
    .addSubcommand(s=>s.setName("enter").setDescription("Enter an active challenge.")
      .addStringOption(o=>o.setName("id").setDescription("Challenge ID").setRequired(true).setMaxLength(36)))
    .addSubcommand(s=>s.setName("rankings").setDescription("View challenge results.")
      .addStringOption(o=>o.setName("id").setDescription("Challenge ID").setRequired(true).setMaxLength(36))),
  async execute(interaction){
    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    if(!interaction.guildId){await interaction.editReply("Community features are available in a Discord server only.");return;}
    const guild=interaction.guildId,user=interaction.user.id,action=interaction.options.getSubcommand();
    try{
      if(action==="join"){await communityService.join(user,guild);await interaction.editReply("Opted in. Your username and coding counts are visible through server rankings. /community leave removes them.");}
      else if(action==="leave"){await communityService.leave(user,guild);await interaction.editReply("Opted out. Your personal learning history remains private.");}
      else if(action==="create_challenge"){
        if(!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){await interaction.editReply("Manage Server permission is required.");return;}
        const c=await communityService.create(guild,interaction.options.getString("title",true),interaction.options.getInteger("days",true));
        await interaction.editReply({content:`Challenge created: \`${c.id}\`, ends <t:${Math.floor(c.endsAt.getTime()/1000)}:F>. Participants can use /community enter.`,allowedMentions:{parse:[]}});
      }else if(action==="challenges"){
        const list=await communityService.list(guild);
        await interaction.editReply({embeds:[new EmbedBuilder().setTitle("Active server challenges").setDescription(list.map(c=>`**${escapeMarkdown(c.title)}** — <t:${Math.floor(c.endsAt.getTime()/1000)}:R>\n\`${c.id}\``).join("\n")||"No active challenges.")],allowedMentions:{parse:[]}});
      }else if(action==="enter"){await communityService.enter(user,guild,interaction.options.getString("id",true));await interaction.editReply("Entered. Only new solves after joining and within the challenge window count.");}
      else {
        const result=await communityService.ranking(guild,action==="rankings"?interaction.options.getString("id",true):undefined);
        const lines=result.results.map((r,i)=>`${i+1}. **${escapeMarkdown(r.username)}** — ${solvePoints(Number(r.confirmed),Number(r.reported))} pts (${r.confirmed} API / ${r.reported} reported)`);
        await interaction.editReply({embeds:[new EmbedBuilder().setTitle(result.title).setDescription(lines.join("\n")||"No participants.").setFooter({text:"Informal rankings only. API counts are public-profile acceptances, not identity-verified. Self-reported solves are shown separately."})],allowedMentions:{parse:[]}});
      }
    }catch(error){await interaction.editReply({content:getAIErrorMessage(error),allowedMentions:{parse:[]}});}
  }
};
export default community;
