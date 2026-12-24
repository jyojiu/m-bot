import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags
} from "discord.js";

import {
  ExperienceLevel,
  SkillCategory
} from "@m-bot/database";

import type { Command } from "../types/index.js";

import {
  userService,
  skillService
} from "../services/index.js";

function formatLabel(value: string): string {

  return value
    .toLowerCase()
    .split("_")
    .map(word =>
      word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
}

function createProgressBar(proficiency: number): string {

  const filled = Math.floor(
    Math.max(0, Math.min(100, proficiency)) / 10
  );

  return "█".repeat(filled) +
    "░".repeat(10 - filled);
}

const skills: Command = {

  data: new SlashCommandBuilder()
    .setName("skills")
    .setDescription("View your technical skills and progress.")

    .addStringOption(option =>
      option
        .setName("category")
        .setDescription("Filter by technical category")
        .addChoices(
          ...Object.values(SkillCategory).map(category => ({
            name: formatLabel(category),
            value: category
          }))
        )
    )

    .addStringOption(option =>
      option
        .setName("level")
        .setDescription("Filter by proficiency level")
        .addChoices(
          ...Object.values(ExperienceLevel).map(level => ({
            name: formatLabel(level),
            value: level
          }))
        )
    )

    .addIntegerOption(option =>
      option
        .setName("page")
        .setDescription("Page number")
        .setMinValue(1)
    ),

  async execute(interaction) {

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral
    });

    const user = await userService.getUser(
      interaction.user.id
    );

    if (!user?.profile?.onboardingCompleted) {

      await interaction.editReply({
        content:
          "Complete your onboarding using `/start` first."
      });

      return;
    }

    // Also initializes skills for existing users who
    // completed onboarding before this feature existed.

    await skillService.initializeUserSkills({
      userId: user.id,
      preferredLanguages:
        user.profile.preferredLanguages,
      interests: user.profile.interests
    });

    const category = Object.values(SkillCategory).find(
      value =>
        value === interaction.options.getString("category")
    );

    const level = Object.values(ExperienceLevel).find(
      value =>
        value === interaction.options.getString("level")
    );

    const page =
      interaction.options.getInteger("page") ?? 1;

    const [result, statistics] = await Promise.all([
      skillService.getUserSkills(user.id, {
        category,
        level,
        page
      }),

      skillService.getStatistics(user.id)
    ]);

    if (result.skills.length === 0) {

      await interaction.editReply({
        content:
          "No skills found for this filter or page. Try `/skills` without filters."
      });

      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle("🧠 Your Technical Skills")
      .setThumbnail(
        interaction.user.displayAvatarURL()
      )
      .setDescription(
        "Track your technical growth with TARS."
      )
      .addFields(
        {
          name: "Total Skills",
          value: String(statistics.totalSkills),
          inline: true
        },
        {
          name: "Average Proficiency",
          value:
            `${statistics.averageProficiency.toFixed(1)}%`,
          inline: true
        },
        {
          name: "Total XP",
          value:
            String(statistics.totalExperiencePoints),
          inline: true
        },
        {
          name: "Skill Distribution",
          value:
            `🌱 Beginner: ${statistics.beginnerSkills}\n` +
            `💻 Intermediate: ${statistics.intermediateSkills}\n` +
            `🚀 Advanced: ${statistics.advancedSkills}\n` +
            `🧠 Expert: ${statistics.expertSkills}`
        }
      );

    for (const userSkill of result.skills) {

      embed.addFields({
        name: userSkill.skill.name,
        value:
          `${formatLabel(userSkill.skill.category)}\n` +
          `${createProgressBar(userSkill.proficiency)} ` +
          `${userSkill.proficiency.toFixed(1)}%\n` +
          `Level: ${formatLabel(userSkill.level)} | ` +
          `XP: ${userSkill.experiencePoints}`
      });
    }

    embed.setFooter({
      text:
        `TARS • Page ${result.page}/${result.totalPages}` +
        ` • ${result.total} matching skills`
    });

    embed.setTimestamp();

    await interaction.editReply({
      embeds: [embed]
    });
  }
};

export default skills;