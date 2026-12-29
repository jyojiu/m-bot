
import {
  SlashCommandBuilder,
  MessageFlags
} from "discord.js";

import {
  AIError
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
