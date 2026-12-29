import { SlashCommandBuilder, MessageFlags, EmbedBuilder, escapeMarkdown } from "discord.js";
import type { Command } from "../types/index.js";
import { studyService } from "../services/study.service.js";
import { getAIErrorMessage } from "../utils/index.js";

const notes: Command = {
  data: new SlashCommandBuilder().setName("notes").setDescription("Manage private technical study notes.")
    .addSubcommand(sub => sub.setName("add").setDescription("Save a study note.")
      .addStringOption(opt => opt.setName("topic").setDescription("Topic").setRequired(true).setMaxLength(100))
      .addStringOption(opt => opt.setName("content").setDescription("Your note").setRequired(true).setMaxLength(3000)))
    .addSubcommand(sub => sub.setName("list").setDescription("View your latest ten notes."))
    .addSubcommand(sub => sub.setName("view").setDescription("Read a saved note.")
      .addStringOption(opt => opt.setName("id").setDescription("Note ID").setRequired(true).setMaxLength(36)))
    .addSubcommand(sub => sub.setName("delete").setDescription("Permanently delete a note.")
      .addStringOption(opt => opt.setName("id").setDescription("Note ID").setRequired(true).setMaxLength(36))),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const user = interaction.user.id;
    const action = interaction.options.getSubcommand();
    try {
      if (action === "add") {
        const note = await studyService.addNote(user, interaction.options.getString("topic", true), interaction.options.getString("content", true));
        await interaction.editReply({ content: `Saved note: \`${note.id}\`` });
      } else if (action === "list") {
        const items = await studyService.notes(user);
        await interaction.editReply({ embeds: [new EmbedBuilder().setTitle("Your study notes").setDescription(items.map(note => `**${escapeMarkdown(note.topic)}** · \`${note.id}\``).join("\n") || "No notes yet.")], allowedMentions: { parse: [] } });
      } else if (action === "view") {
        const note = await studyService.note(user, interaction.options.getString("id", true));
        await interaction.editReply(note ? { embeds: [new EmbedBuilder().setTitle(note.topic).setDescription(note.content)], allowedMentions: { parse: [] } } : { content: "No matching note." });
      } else {
        await interaction.editReply({ content: await studyService.deleteNote(user, interaction.options.getString("id", true)) ? "Note deleted." : "No matching note." });
      }
    } catch (error) {
      await interaction.editReply({ content: getAIErrorMessage(error), allowedMentions: { parse: [] } });
    }
  }
};
export default notes;
