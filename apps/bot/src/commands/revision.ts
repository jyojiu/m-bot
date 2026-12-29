import { SlashCommandBuilder, MessageFlags, EmbedBuilder, escapeMarkdown } from "discord.js";
import type { Command } from "../types/index.js";
import { studyService } from "../services/study.service.js";
import { getAIErrorMessage } from "../utils/index.js";
import type { RevisionGrade } from "../utils/revision-schedule.utils.js";

const revision: Command = {
  data: new SlashCommandBuilder().setName("revision").setDescription("Study private flashcards with spaced repetition.")
    .addSubcommand(sub => sub.setName("add").setDescription("Create a flashcard.")
      .addStringOption(opt => opt.setName("topic").setDescription("Topic").setRequired(true).setMaxLength(100))
      .addStringOption(opt => opt.setName("question").setDescription("Question").setRequired(true).setMaxLength(500))
      .addStringOption(opt => opt.setName("answer").setDescription("Answer").setRequired(true).setMaxLength(1500)))
    .addSubcommand(sub => sub.setName("generate").setDescription("Generate and save AI flashcards.")
      .addStringOption(opt=>opt.setName("topic").setDescription("Technical topic").setRequired(true).setMaxLength(100))
      .addIntegerOption(opt=>opt.setName("count").setDescription("Number of cards").setMinValue(1).setMaxValue(5)))
    .addSubcommand(sub=>sub.setName("analytics").setDescription("View due workload, advanced cards and recall outcomes."))
    .addSubcommand(sub => sub.setName("due").setDescription("Show up to five flashcards due for review."))
    .addSubcommand(sub => sub.setName("list").setDescription("Show the next five flashcards by due date."))
    .addSubcommand(sub => sub.setName("reveal").setDescription("Reveal a flashcard answer.")
      .addStringOption(opt => opt.setName("id").setDescription("Card ID").setRequired(true).setMaxLength(36)))
    .addSubcommand(sub => sub.setName("grade").setDescription("Record how well you recalled a due flashcard.")
      .addStringOption(opt => opt.setName("id").setDescription("Card ID").setRequired(true).setMaxLength(36))
      .addStringOption(opt => opt.setName("result").setDescription("Recall quality").setRequired(true)
        .addChoices({ name: "Again", value: "again" }, { name: "Hard", value: "hard" }, { name: "Good", value: "good" })))
    .addSubcommand(sub => sub.setName("delete").setDescription("Delete a flashcard.")
      .addStringOption(opt => opt.setName("id").setDescription("Card ID").setRequired(true).setMaxLength(36))),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const user = interaction.user.id;
    const action = interaction.options.getSubcommand();
    try {
      if(action==="generate") {
        const count=await studyService.generate(user,interaction.id,interaction.options.getString("topic",true),interaction.options.getInteger("count")??3);
        await interaction.editReply(`Generated and saved ${count} cards. Use /revision due.`);
      } else if(action==="analytics") {
        const stats=await studyService.analytics(user);
        await interaction.editReply({embeds:[new EmbedBuilder().setTitle("Revision analytics").setDescription(`Total cards: ${stats.total} · due: ${stats.due} · advanced stage: ${stats.mastered}

**Recall grades (since tracking began):**
${stats.grades.map(g=>`${g.grade}: ${g.count}`).join("\n")||"No grades yet"}

**Due topics:**
${stats.topics.map(t=>`${escapeMarkdown(t.topic)}: ${t.count}`).join("\n")||"None"}`)],allowedMentions:{parse:[]}});
      } else if (action === "add") {
        const card = await studyService.addCard(user, interaction.options.getString("topic", true), interaction.options.getString("question", true), interaction.options.getString("answer", true));
        await interaction.editReply({ content: `Flashcard saved and due now. ID: \`${card.id}\`` });
      } else if (action === "due" || action === "list") {
        const cards = await studyService.cards(user, action === "due");
        const embed = new EmbedBuilder().setTitle(action === "due" ? "Due flashcards" : "Upcoming flashcards")
          .setDescription(cards.length ? "Recall the answer before using /revision reveal. Then grade your recall." : "No matching flashcards.");
        for (const card of cards) {
          embed.addFields({ name: card.topic, value: `${card.question}\nID: \`${card.id}\` · <t:${Math.floor(card.dueAt.getTime()/1000)}:R>` });
        }
        await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
      } else {
        const id = interaction.options.getString("id", true);
        if (action === "reveal") {
          const card = await studyService.reveal(user, id);
          await interaction.editReply(card ? { embeds: [new EmbedBuilder().setTitle("Flashcard answer").setDescription(`**Question:** ${card.question}\n\n**Answer:** ${card.answer}`)], allowedMentions: { parse: [] } } : { content: "No matching flashcard." });
        } else if (action === "grade") {
          const grade = interaction.options.getString("result", true) as RevisionGrade;
          const next = await studyService.grade(user, id, grade);
          await interaction.editReply({ content: next ? `Review saved. Next review <t:${Math.floor(next.dueAt.getTime()/1000)}:R>.` : "Card not found or not currently due." });
        } else {
          await interaction.editReply({ content: await studyService.deleteCard(user, id) ? "Flashcard deleted." : "No matching flashcard." });
        }
      }
    } catch (error) {
      await interaction.editReply({ content: getAIErrorMessage(error), allowedMentions: { parse: [] } });
    }
  }
};
export default revision;
