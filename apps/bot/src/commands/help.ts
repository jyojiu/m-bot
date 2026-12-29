import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags
} from "discord.js";

import type {
  Command
} from "../types/index.js";

const help: Command = {

  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription(
      "See what TARS can help you with."
    ),

  async execute(interaction) {

    const embed = new EmbedBuilder()
      .setColor(0x5865F2)

      .setTitle(
        "🤖 TARS — AI Developer Companion"
      )

      .setDescription(
        "Your personalized companion for learning and practicing software engineering."
      )

      .addFields(
        {
          name: "👤 Developer Profile",

          value: [
            "`/start` — Start or resume onboarding.",
            "`/profile` — View your developer profile.",
            "`/settings` — Manage your preferences.",
            "`/skills` — Manage your technical skills."
          ].join("\n")
        },

        {
          name: "🧠 AI Configuration",

          value: [
            "`/ai setup` — Connect an AI provider.",
            "`/ai configurations` — View saved configurations.",
            "`/ai select` — Select the default configuration.",
            "`/ai update` — Update configuration details.",
            "`/ai remove` — Remove a configuration.",
            "`/ai enable` — Enable a configuration.",
            "`/ai disable` — Disable a configuration.",
            "`/ai preferences` — Manage AI preferences.",
            "/ai test — Test an AI provider connection.",
            "/ai models — Discover available model IDs.",
            "/ai usage — View request and token usage.",
          ].join("\n")
        },

        {
          name: "💻 Learning and Practice",

          value: [
            "/ask — Ask your AI mentor a programming question.",
            "`/practice start` — Generate and save a coding challenge.",
            "`/practice view/list/hint/submit` — Resume, get hints, and request static AI code review.",
            "`/roadmap create` — Generate a weekly learning plan.",
            "`/roadmap view/list/complete` — Track learning milestones.",
            "`/progress` — Track personal XP, level and streak.",
            "`/badges` — Achievements and rewards.",
            "`/community join/challenges/leaderboard` — Opt-in server challenges.",
            "`/sheet explore/follow/import/progress` — Track coding sheets.",
            "`/platform link/sync` · `/solve log/points` — Coding profiles and problem points.",
            "`/notes add/list/view/delete` — Private study notes.",
            "`/revision add/generate/due/grade/analytics` — Spaced flashcard practice.",
            "`/interview start/answer/status/cancel` — Stateful mock interviews."
          ].join("\n")
        },

        {
          name: "Developer tools",
          value: [
            "`/dev review` · `/dev debug` · `/dev explain` · `/dev refactor`",
            "`/dev systemdesign` · `/dev interview` · `/dev interview_feedback` · `/dev project`"
          ].join("\n")
        },

        {
          name: "🛠️ Utilities",

          value: [
            "`/reminder enable/status/disable` — Opt into daily DMs.",
            "`/ping` — Check bot availability.",
            "`/help` — View this command list."
          ].join("\n")
        },
        {
          name: "🧠 Conversation Memory",

          value: [

            "/memory status — View conversation memory.",

            "/memory enable — Remember previous questions.",

            "/memory clear — Delete conversation history.",

            "/memory disable — Disable and delete memory."

          ].join("\n")
        },
        {
          name: "📝 Technical Assessment",

          value: [

            "/assessment start — Start a technical assessment.",

            "/assessment next — Continue your assessment.",

            "/assessment status — View assessment progress.",

            "/assessment cancel — Cancel the active assessment.",
            "/assessment history — View past assessments.",
            "/assessment insights — View proficiency and skill gaps."

          ].join("\n")
        }
      )

      .setFooter({
        text: "TARS • AI Developer Companion"
      })

      .setTimestamp();

    await interaction.reply({
      embeds: [embed],

      flags: MessageFlags.Ephemeral
    });
  }
};

export default help;