import { SlashCommandBuilder, MessageFlags, EmbedBuilder } from "discord.js";
import { AssessmentDifficulty } from "@m-bot/database";
import type { Command } from "../types/index.js";
import { interviewService } from "../services/interview.service.js";
import { getAIErrorMessage } from "../utils/index.js";
const interview:Command={
  data:new SlashCommandBuilder().setName("interview").setDescription("Run a stateful AI technical mock interview.")
    .addSubcommand(s=>s.setName("start").setDescription("Start a new interview.")
      .addStringOption(o=>o.setName("topic").setDescription("Technical topic").setRequired(true).setMaxLength(100))
      .addIntegerOption(o=>o.setName("rounds").setDescription("Questions (1–5)").setMinValue(1).setMaxValue(5))
      .addStringOption(o=>o.setName("difficulty").setDescription("Difficulty").addChoices(...Object.values(AssessmentDifficulty).map(value=>({name:value,value})))))
    .addSubcommand(s=>s.setName("answer").setDescription("Submit an answer; stored privately and sent to your AI provider.")
      .addStringOption(o=>o.setName("answer").setDescription("Your technical answer, without secrets").setRequired(true).setMaxLength(3000)))
    .addSubcommand(s=>s.setName("status").setDescription("Resume or view the latest interview."))
    .addSubcommand(s=>s.setName("cancel").setDescription("Cancel your active interview.")),
  async execute(interaction){
    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    const user=interaction.user.id,action=interaction.options.getSubcommand();
    try{
      if(action==="start"){
        const difficulty=Object.values(AssessmentDifficulty).find(d=>d===interaction.options.getString("difficulty"))??AssessmentDifficulty.MEDIUM;
        const s=await interviewService.start(user,interaction.id,interaction.options.getString("topic",true),difficulty,interaction.options.getInteger("rounds")??3);
        await interaction.editReply({embeds:[new EmbedBuilder().setTitle(`Interview: ${s.topic}`).setDescription(`Question 1/${s.roundCount}\n${s.currentQuestion}\nUse /interview answer.`)],allowedMentions:{parse:[]}});
      }else if(action==="answer"){
        const r=await interviewService.answer(user,interaction.id,interaction.options.getString("answer",true));
        await interaction.editReply({embeds:[new EmbedBuilder().setTitle(r.final?"Interview completed":"Interview feedback").setDescription(`**AI practice score: ${r.score}/10**\n${r.feedback}\n\n**Total: ${r.total}/${r.answeredCount*10}**\n${r.final?"Interview complete.":`Next question (${r.answeredCount+1}/${r.roundCount}): ${r.nextQuestion}`}`)],allowedMentions:{parse:[]}});
      }else if(action==="status"){
        const s=await interviewService.status(user);
        await interaction.editReply({content:s?`${s.status} · ${s.answeredCount}/${s.roundCount} answered · ${s.scoreTotal} points\n${s.currentQuestion}`:"No interview yet.",allowedMentions:{parse:[]}});
      }else await interaction.editReply(await interviewService.cancel(user)?"Interview cancelled.":"No active interview.");
    }catch(error){await interaction.editReply({content:getAIErrorMessage(error),allowedMentions:{parse:[]}});}
  }
};
export default interview;
