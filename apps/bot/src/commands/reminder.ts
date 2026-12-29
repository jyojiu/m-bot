import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { getPrisma } from "@m-bot/database";
import { userRepository } from "../repositories/index.js";
import type { Command } from "../types/index.js";
import { localTime } from "../utils/reminder-time.utils.js";

const reminder: Command = {
  data: new SlashCommandBuilder().setName("reminder").setDescription("Manage opt-in daily learning and revision DMs.")
    .addSubcommand(sub => sub.setName("enable").setDescription("Enable daily reminders at your local hour.")
      .addIntegerOption(opt => opt.setName("hour").setDescription("Local hour (0–23)").setRequired(true).setMinValue(0).setMaxValue(23))
      .addStringOption(opt => opt.setName("timezone").setDescription("IANA timezone, e.g. Asia/Kolkata").setMaxLength(80))
      .addBooleanOption(opt => opt.setName("learning").setDescription("Include daily learning reminders"))
      .addBooleanOption(opt => opt.setName("revision").setDescription("Include due flashcards")))
    .addSubcommand(sub => sub.setName("disable").setDescription("Stop all daily reminders."))
    .addSubcommand(sub => sub.setName("status").setDescription("View your reminder settings.")),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const user = await userRepository.findByDiscordId(interaction.user.id);
    if (!user?.profile?.onboardingCompleted || !user.isActive) { await interaction.editReply("Complete onboarding with /start."); return; }
    const prisma = getPrisma();
    const action = interaction.options.getSubcommand();
    if (action === "disable") {
      await prisma.reminderPreference.updateMany({ where: { userId: user.id }, data: { enabled: false } });
      await interaction.editReply("Daily reminders disabled."); return;
    }
    if (action === "enable") {
      const timezone = interaction.options.getString("timezone") ?? user.profile.timezone;
      try { localTime(new Date(), timezone); } catch { await interaction.editReply("Enter a valid IANA timezone, such as Asia/Kolkata."); return; }
      const hour = interaction.options.getInteger("hour", true);
      const learning = interaction.options.getBoolean("learning") ?? true;
      const revision = interaction.options.getBoolean("revision") ?? true;
      if (!learning && !revision) { await interaction.editReply("Select at least one type of reminder."); return; }
      await prisma.reminderPreference.upsert({ where: { userId: user.id }, create: { userId: user.id, enabled: true, hour, timezone, learning, revision }, update: { enabled: true, hour, timezone, learning, revision } });
    }
    const result = await prisma.reminderPreference.findUnique({ where: { userId: user.id } });
    await interaction.editReply({ content: result?.enabled
      ? `Reminders enabled at ${String(result.hour).padStart(2,"0")}:00 (${result.timezone}) · learning: ${result.learning} · revision: ${result.revision}. ${process.env.REDIS_URL ? "Allow bot DMs to receive them." : "Redis is not configured on the bot host; delivery is inactive."}`
      : "Reminders disabled. Use /reminder enable to opt in.", allowedMentions: { parse: [] } });
  }
};
export default reminder;
