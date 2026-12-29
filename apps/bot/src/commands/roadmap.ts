import { SlashCommandBuilder, MessageFlags, EmbedBuilder, escapeMarkdown } from "discord.js";
import type { Command } from "../types/index.js";
import { roadmapService } from "../services/roadmap.service.js";
import { getAIErrorMessage } from "../utils/index.js";

type Plan = NonNullable<Awaited<ReturnType<typeof roadmapService.view>>>;

function renderPlan(plan: Plan) {
  const completed = plan.tasks.filter(task => task.completedAt !== null).length;
  const embed = new EmbedBuilder().setColor(0x5865F2).setTitle("Your learning roadmap")
    .setDescription(`**Goal:** ${escapeMarkdown(plan.goal)}\n**Progress:** ${completed}/${plan.tasks.length} milestones · ${plan.dailyMinutes} min/day\nPlan ID: \`${plan.id}\`\nUse \`/roadmap complete\` to mark a milestone done.`);
  for (const task of plan.tasks) {
    embed.addFields({
      name: `${task.completedAt ? "✅" : "⬜"} Week ${task.position}: ${task.title}`.slice(0, 256),
      value: task.description
    });
  }
  return embed;
}

const roadmap: Command = {
  data: new SlashCommandBuilder().setName("roadmap").setDescription("Create and track a technical learning plan.")
    .addSubcommand(sub => sub.setName("create").setDescription("Generate a personalized learning plan.")
      .addStringOption(opt => opt.setName("goal").setDescription("Technical learning goal").setRequired(true).setMinLength(3).setMaxLength(250))
      .addIntegerOption(opt => opt.setName("weeks").setDescription("Number of weeks").setRequired(true).setMinValue(1).setMaxValue(8))
      .addIntegerOption(opt => opt.setName("daily_minutes").setDescription("Minutes available per day; defaults to 30 or your shared preference").setMinValue(10).setMaxValue(240)))
    .addSubcommand(sub => sub.setName("view").setDescription("View the latest or a specific roadmap.")
      .addStringOption(opt => opt.setName("plan").setDescription("Plan ID").setMaxLength(36)))
    .addSubcommand(sub => sub.setName("list").setDescription("List your five most recent roadmaps."))
    .addSubcommand(sub => sub.setName("complete").setDescription("Mark a weekly milestone as complete.")
      .addStringOption(opt => opt.setName("plan").setDescription("Plan ID shown in roadmap").setRequired(true).setMaxLength(36))
      .addIntegerOption(opt => opt.setName("week").setDescription("Week number").setRequired(true).setMinValue(1).setMaxValue(8))),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const user = interaction.user.id;
    const action = interaction.options.getSubcommand();
    try {
      if (action === "create") {
        const plan = await roadmapService.create(user, interaction.id, interaction.options.getString("goal", true),
          interaction.options.getInteger("weeks", true), interaction.options.getInteger("daily_minutes") ?? undefined);
        await interaction.editReply({ embeds: [renderPlan(plan)], allowedMentions: { parse: [] } });
      } else if (action === "view") {
        const plan = await roadmapService.view(user, interaction.options.getString("plan") ?? undefined);
        await interaction.editReply(plan ? { embeds: [renderPlan(plan)], allowedMentions: { parse: [] } } : { content: "No roadmap found. Use `/roadmap create`." });
      } else if (action === "list") {
        const plans = await roadmapService.list(user);
        const lines = plans.map(plan => `**${escapeMarkdown(plan.goal.slice(0, 100))}** — ${plan.tasks.filter(task => task.completedAt).length}/${plan.tasks.length} done\n\`${plan.id}\``);
        await interaction.editReply({ embeds: [new EmbedBuilder().setTitle("Recent roadmaps").setDescription(lines.join("\n\n") || "No roadmaps yet.")], allowedMentions: { parse: [] } });
      } else {
        const result = await roadmapService.complete(user, interaction.options.getString("plan", true), interaction.options.getInteger("week", true));
        await interaction.editReply({ content: result === "COMPLETED" ? "✅ Milestone completed!" : result === "ALREADY_COMPLETED" ? "That milestone was already completed." : "No matching milestone found in your roadmaps." });
      }
    } catch (error) {
      console.warn("[Roadmap] Request failed.", { interactionId: interaction.id });
      await interaction.editReply({ content: getAIErrorMessage(error), allowedMentions: { parse: [] } });
    }
  }
};
export default roadmap;
