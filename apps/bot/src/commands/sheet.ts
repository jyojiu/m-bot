import { SlashCommandBuilder, MessageFlags, EmbedBuilder, escapeMarkdown } from "discord.js";
import type { Command } from "../types/index.js";
import { SHEET_CATALOG } from "../data/sheet-catalog.js";
import { codingTracker } from "../services/coding-tracker.service.js";
import { getAIErrorMessage } from "../utils/index.js";
const sheet: Command = {
  data: new SlashCommandBuilder().setName("sheet").setDescription("Explore and track coding sheets.")
    .addSubcommand(s => s.setName("explore").setDescription("Explore public coding sheet sources."))
    .addSubcommand(s => s.setName("follow").setDescription("Follow a catalog sheet.")
      .addStringOption(o => o.setName("sheet").setDescription("Sheet").setRequired(true).addChoices(
        { name: "TARS Foundations (preloaded)", value: "tars-starter" },
        ...SHEET_CATALOG.map(item => ({ name: item.title, value: item.id })) )))
    .addSubcommand(s => s.setName("custom").setDescription("Create a personal coding sheet.").addStringOption(o=>o.setName("title").setDescription("Title").setRequired(true).setMaxLength(100)))
    .addSubcommand(s => s.setName("import").setDescription("Import problem URLs from a sheet into your tracker.")
      .addStringOption(o=>o.setName("id").setDescription("Your followed sheet ID").setRequired(true).setMaxLength(36))
      .addStringOption(o=>o.setName("links").setDescription("Problem URLs separated by spaces or newlines").setRequired(true).setMaxLength(4000)))
    .addSubcommand(s=>s.setName("list").setDescription("List recently followed sheets."))
    .addSubcommand(s=>s.setName("progress").setDescription("See completion and problem links.")
      .addStringOption(o=>o.setName("id").setDescription("Sheet ID").setRequired(true).setMaxLength(36))
      .addIntegerOption(o=>o.setName("page").setDescription("Page").setMinValue(1).setMaxValue(1000))),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const user=interaction.user.id, action=interaction.options.getSubcommand();
    try {
      if(action==="explore") {
        const lines=["**TARS Foundations** — preloaded original starter list.", ...SHEET_CATALOG.map(s=>`[${s.title}](${s.url}) · \`${s.id}\``)];
        await interaction.editReply({ embeds:[new EmbedBuilder().setTitle("Coding sheet catalog").setDescription(lines.join("\n")+"\n\nFollow a sheet and import its problem links. Source content stays on the publisher’s site.")], allowedMentions:{parse:[]} });
      } else if(action==="follow"||action==="custom") {
        const s=action==="follow"?await codingTracker.follow(user, interaction.options.getString("sheet",true)):await codingTracker.custom(user,interaction.options.getString("title",true));
        await interaction.editReply({content:`Saved sheet: \`${s.id}\`. Use /sheet import to add problem links and /sheet progress to track them.`,allowedMentions:{parse:[]}});
      } else if(action==="import") {
        const count=await codingTracker.importProblems(user,interaction.options.getString("id",true),interaction.options.getString("links",true));
        await interaction.editReply(`Imported ${count} new unique problems.`);
      } else if(action==="list") {
        const list=await codingTracker.list(user);
        await interaction.editReply({embeds:[new EmbedBuilder().setTitle("Followed sheets").setDescription(list.map(s=>`**${escapeMarkdown(s.title)}** · ${s._count.problems} problems · \`${s.id}\``).join("\n")||"No followed sheets.")],allowedMentions:{parse:[]}});
      } else {
        const result=await codingTracker.view(user,interaction.options.getString("id",true),interaction.options.getInteger("page")??1);
        const lines=result.items.map(p=>`${p.solved?"✅":"⬜"} ${p.position}. [${escapeMarkdown(p.problemKey.split(":").at(-1)!.replaceAll("-"," ").slice(0,60)).replaceAll("]","\\]")}](${p.url.replaceAll(")","%29")})`);
        await interaction.editReply({embeds:[new EmbedBuilder().setTitle(result.sheet.title).setDescription(`${result.completed}/${result.sheet._count.problems} tracked problems completed. Page ${interaction.options.getInteger("page")??1}/${Math.max(1,Math.ceil(result.sheet._count.problems/5))}.\n${result.sheet.sourceUrl??""}\n${lines.join("\n").slice(0,3000)||"Import links to start."}\nUse /solve log to mark a solution.`)],allowedMentions:{parse:[]}});
      }
    } catch(error){await interaction.editReply({content:getAIErrorMessage(error),allowedMentions:{parse:[]}});}
  }
};
export default sheet;
