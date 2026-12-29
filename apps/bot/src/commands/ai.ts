
import {
  SlashCommandBuilder,
  MessageFlags,
  EmbedBuilder,
  AttachmentBuilder
} from "discord.js";

import {
  AIError,
  AIUsagePeriod
} from "@m-bot/ai";

import type {
  Command
} from "../types/index.js";

import {
  aiConfigurationService
} from "../services/index.js";

import {
  showAIConnectionTestMenu
} from "../interactions/ai/index.js";

import {
  buildAIProviderMenu,
  buildAIConfigurationList,
  buildAIConfigurationMenu,
  buildAIPreferencesMessage,
  buildAIErrorMessage,
  getSafeAIErrorMessage,
  isConfigurationAction
} from "../interactions/index.js";

const ai: Command = {

  data: new SlashCommandBuilder()

    .setName("ai")

    .setDescription(
      "Manage your personal AI mentor configuration."
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName("setup")
        .setDescription(
          "Connect a new AI provider."
        )
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName("configurations")
        .setDescription(
          "View your saved AI configurations."
        )
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName("select")
        .setDescription(
          "Select your default AI configuration."
        )
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName("update")
        .setDescription(
          "Update an AI configuration."
        )
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName("remove")
        .setDescription(
          "Remove an AI configuration."
        )
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName("enable")
        .setDescription(
          "Enable a disabled AI configuration."
        )
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName("disable")
        .setDescription(
          "Disable an AI configuration."
        )
    )

    .addSubcommand(subcommand =>
      subcommand

        .setName("test")

        .setDescription(
          "Test your AI provider connection."
        )
    )

    .addSubcommand(subcommand => subcommand
      .setName("models")
      .setDescription("Discover models from a saved AI provider.")
      .addStringOption(option => option.setName("configuration")
        .setDescription("Exact saved configuration name").setRequired(true).setMaxLength(50)))
    .addSubcommand(subcommand => subcommand
      .setName("usage")
      .setDescription("View your recorded AI request and token usage.")
      .addStringOption(option => option.setName("period")
        .setDescription("Date range (UTC)")
        .addChoices(
          { name: "Today (UTC)", value: AIUsagePeriod.TODAY },
          { name: "Last 7 days", value: AIUsagePeriod.LAST_7_DAYS },
          { name: "Last 30 days", value: AIUsagePeriod.LAST_30_DAYS },
          { name: "All time", value: AIUsagePeriod.ALL_TIME }
        )))
    .addSubcommand(subcommand =>
      subcommand
        .setName("preferences")
        .setDescription(
          "View or update your AI preferences."
        )

        .addBooleanOption(option =>
          option
            .setName("enabled")
            .setDescription(
              "Enable or disable AI mentoring."
            )
            .setRequired(false)
        )

        .addBooleanOption(option =>
          option
            .setName("context_sharing")
            .setDescription(
              "Allow TARS to send relevant developer profile context to your AI provider."
            )
            .setRequired(false)
        )
    ),

  async execute(interaction) {

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral
    });

    try {

      const action =
        interaction.options.getSubcommand();

      const discordId =
        interaction.user.id;

      /**
       * Setup a new configuration.
       */
      if (action === "setup") {

        // Verify registration and onboarding.

        await aiConfigurationService.getConfigurations(
          discordId
        );

        const providers =
          aiConfigurationService.getSupportedProviders();

        await interaction.editReply(
          buildAIProviderMenu(
            discordId,
            providers
          )
        );

        return;
      }

      /**
       * List configurations.
       */
      if (action === "configurations") {

        const result =
          await aiConfigurationService.getConfigurations(
            discordId
          );

        await interaction.editReply(
          buildAIConfigurationList(result)
        );

        return;
      }

      if (action === "test") {

  await showAIConnectionTestMenu(
    interaction
  );

  return;
}

      if (action === "models") {
        const name = interaction.options.getString("configuration", true);
        const models = await aiConfigurationService.listModels(discordId, name, interaction.id);
        if (!models.length) {
          await interaction.editReply({ content: "This provider returned no supported text models." });
          return;
        }
        const ids = [...new Set(models.map(model => model.id))].sort();
        // Attach the complete list as plain text so long model IDs and large catalogs stay copyable.
        await interaction.editReply({
          content: `Found ${ids.length} models. Copy a model ID from the attachment into \`/ai update\`, then run \`/ai test\`. Availability does not guarantee generation access.`,
          files: [new AttachmentBuilder(Buffer.from(ids.join("\n"), "utf8"), { name: "tars-models.txt" })],
          allowedMentions: { parse: [] }
        });
        return;
      }

      if (action === "usage") {
        const requestedPeriod = interaction.options.getString("period");
        const period = Object.values(AIUsagePeriod).find(value => value === requestedPeriod) ?? AIUsagePeriod.LAST_7_DAYS;
        const stats = await aiConfigurationService.getUsage(discordId, period);
        const providers = stats.providerUsage.map(item => `${item.provider}: ${item.totalRequests} requests · ${item.totalTokens} reported tokens`).join("\n");
        const features = stats.featureUsage.map(item => `${item.feature}: ${item.totalRequests} requests`).join("\n");
        const embed = new EmbedBuilder().setColor(0x5865F2).setTitle("Your AI usage")
          .setDescription(`${period.replaceAll("_", " ")} (UTC) · generation logs only; provider token reporting can be incomplete.`)
          .addFields(
            { name: "Requests", value: String(stats.totalRequests), inline: true },
            { name: "Successful", value: String(stats.successfulRequests), inline: true },
            { name: "Pending", value: String(stats.pendingRequests), inline: true },
            { name: "Other terminal outcomes", value: String(stats.totalRequests - stats.successfulRequests - stats.pendingRequests), inline: true },
            { name: "Reported tokens", value: `${stats.totalTokens} across ${stats.requestsWithTokenUsage} requests`, inline: true },
            { name: "Average latency", value: stats.averageLatencyMs == null ? "Unavailable" : `${stats.averageLatencyMs} ms`, inline: true },
            { name: "By provider", value: providers || "No usage recorded." },
            { name: "By feature", value: features || "No usage recorded." }
          );
        await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
        return;
      }

      /**
       * View or update user preferences.
       */
      if (action === "preferences") {

        const enabled =
          interaction.options.getBoolean(
            "enabled"
          );

        const contextSharing =
          interaction.options.getBoolean(
            "context_sharing"
          );

        if (
          enabled === null &&
          contextSharing === null
        ) {

          const preferences =
            await aiConfigurationService.getPreferences(
              discordId
            );

          await interaction.editReply(
            buildAIPreferencesMessage(preferences)
          );

          return;
        }

        const preferences =
          await aiConfigurationService.updatePreferences(
            discordId,

            {
              ...(enabled !== null
                ? {
                    aiEnabled: enabled
                  }
                : {}),

              ...(contextSharing !== null
                ? {
                    contextSharingEnabled:
                      contextSharing
                  }
                : {})
            }
          );

        await interaction.editReply(
          buildAIPreferencesMessage(preferences)
        );

        return;
      }

      /**
       * Configuration management actions.
       */
      if (isConfigurationAction(action)) {

        const result =
          await aiConfigurationService.getConfigurations(
            discordId
          );

        await interaction.editReply(
          buildAIConfigurationMenu(
            discordId,

            action,

            result.configurations
          )
        );

        return;
      }

      await interaction.editReply({
        content: "Unsupported AI command."
      });

    } catch (error) {

      console.warn("[AI Command]", {
        code:
          error instanceof AIError
            ? error.code
            : "UNEXPECTED_ERROR"
      });

      await interaction.editReply(
        buildAIErrorMessage(
          getSafeAIErrorMessage(error)
        )
      );
    }
  }
};

export default ai;
