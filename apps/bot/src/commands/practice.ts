import { MessageFlags, SlashCommandBuilder, EmbedBuilder, escapeMarkdown } from "discord.js";
import { AssessmentDifficulty } from "@m-bot/database";
import type { Command } from "../types/index.js";
import { practiceService } from "../services/practice.service.js";
import { formatAIResponse, getAIErrorMessage } from "../utils/index.js";

type Exercise = Awaited<ReturnType<typeof practiceService.view>>;

function renderExercise(exercise: Exercise) {
  return new EmbedBuilder().setColor(0x5865F2).setTitle(exercise.title)
    .setDescription(`${exercise.prompt}\n\nDifficulty: ${exercise.difficulty}\nExercise ID: \`${exercise.id}\``)
    .addFields({ name: "Examples", value: exercise.examples },
      { name: "Next step", value: "Use `/practice hint` if stuck or `/practice submit` for an AI static code review." });
}

const practice: Command = {
  data: new SlashCommandBuilder().setName("practice").setDescription("Practice coding with original exercises and AI feedback.")
    .addSubcommand(sub => sub.setName("start").setDescription("Generate and save a coding challenge.")
      .addStringOption(opt => opt.setName("topic").setDescription("Any software engineering topic").setRequired(true).setMinLength(2).setMaxLength(150))
      .addStringOption(opt => opt.setName("difficulty").setDescription("Challenge difficulty")
        .addChoices({ name: "Easy", value: AssessmentDifficulty.EASY }, { name: "Medium", value: AssessmentDifficulty.MEDIUM }, { name: "Hard", value: AssessmentDifficulty.HARD })))
    .addSubcommand(sub => sub.setName("list").setDescription("List your five latest challenges."))
    .addSubcommand(sub => sub.setName("view").setDescription("Retrieve a saved challenge.")
      .addStringOption(opt => opt.setName("exercise").setDescription("Exercise ID").setRequired(true).setMaxLength(36)))
    .addSubcommand(sub => sub.setName("hint").setDescription("Reveal a progressive hint.")
      .addStringOption(opt => opt.setName("exercise").setDescription("Exercise ID").setRequired(true).setMaxLength(36))
      .addIntegerOption(opt => opt.setName("number").setDescription("Hint 1–3").setRequired(true).setMinValue(1).setMaxValue(3)))
    .addSubcommand(sub => sub.setName("submit").setDescription("Send a code snippet to your AI provider for static review, not execution.")
      .addStringOption(opt => opt.setName("exercise").setDescription("Exercise ID").setRequired(true).setMaxLength(36))
      .addStringOption(opt => opt.setName("language").setDescription("Programming language").setRequired(true).setMaxLength(50))
      .addStringOption(opt => opt.setName("code").setDescription("Code to review; never include credentials").setRequired(true).setMaxLength(4000))),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const user = interaction.user.id;
    const action = interaction.options.getSubcommand();
    try {
      if (action === "start") {
        const difficulty = Object.values(AssessmentDifficulty).find(value => value === interaction.options.getString("difficulty")) ?? AssessmentDifficulty.EASY;
        const exercise = await practiceService.start(user, interaction.id, interaction.options.getString("topic", true), difficulty);
        await interaction.editReply({ embeds: [renderExercise(exercise)], allowedMentions: { parse: [] } });
      } else if (action === "list") {
        const items = await practiceService.list(user);
        const description = items.map(exercise => `**${escapeMarkdown(exercise.title)}** · ${exercise.difficulty} · ${exercise.reviewCount} reviews\n\`${exercise.id}\``).join("\n\n");
        await interaction.editReply({ embeds: [new EmbedBuilder().setTitle("Your coding challenges").setDescription(description || "No exercises yet. Use `/practice start`.")], allowedMentions: { parse: [] } });
      } else {
        const exerciseId = interaction.options.getString("exercise", true);
        if (action === "view") {
          const exercise = await practiceService.view(user, exerciseId);
          await interaction.editReply({ embeds: [renderExercise(exercise)], allowedMentions: { parse: [] } });
        } else if (action === "hint") {
          const number = interaction.options.getInteger("number", true);
          const hint = await practiceService.hint(user, exerciseId, number);
          await interaction.editReply({ content: `**Hint ${number}/3**\n${hint}`, allowedMentions: { parse: [] } });
        } else {
          const response = await practiceService.review(user, interaction.id, exerciseId,
            interaction.options.getString("language", true), interaction.options.getString("code", true));
          const formatted = formatAIResponse(response);
          await interaction.editReply({
            ...formatted, content: `**Static AI review — code was not executed.**\n${formatted.content}`
          });
        }
      }
    } catch (error) {
      console.warn("[Practice] Request failed.", { interactionId: interaction.id });
      await interaction.editReply({ content: getAIErrorMessage(error), allowedMentions: { parse: [] } });
    }
  }
};
export default practice;
