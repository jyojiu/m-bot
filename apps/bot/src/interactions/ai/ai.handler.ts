
import {
  MessageFlags
} from "discord.js";

import type {
  StringSelectMenuInteraction,
  ButtonInteraction,
  ModalSubmitInteraction
} from "discord.js";

import {
  AIProvider,
  AIError,
  AIErrorCode
} from "@m-bot/ai";

import {
  aiConfigurationService
} from "../../services/index.js";

import {
  AI_CUSTOM_ID_PREFIX,
  AI_MODAL_FIELDS
} from "../../constants/index.js";

import {
  buildAISetupModal,
  buildAIUpdateModal,
  buildAIConfigurationResult,
  buildAIRemovalConfirmation,
  buildAISuccessMessage,
  buildAIErrorMessage,
  isConfigurationAction
} from "./ai.components.js";

type AIInteraction =
  | ButtonInteraction
  | StringSelectMenuInteraction
  | ModalSubmitInteraction;

/**
 * Safe user-facing errors.
 *
 * Do not directly return provider response bodies,
 * database errors or raw credential-related exceptions.
 */
export function getSafeAIErrorMessage(
  error: unknown
): string {

  if (!(error instanceof AIError)) {

    return "Something went wrong. Please try again.";
  }

  switch (error.code) {

    case AIErrorCode.PERMISSION_DENIED:
      return "Complete your registration and onboarding using `/start` first.";

    case AIErrorCode.CONFIGURATION_NOT_FOUND:
      return "This AI configuration could not be found.";

    case AIErrorCode.INVALID_CONFIGURATION:
      return [
        "The configuration details are invalid.",
        "Check the name, model, configuration limits and duplicate names."
      ].join("\n");

    case AIErrorCode.PROVIDER_NOT_SUPPORTED:
      return "This AI provider is not supported.";

    case AIErrorCode.INVALID_API_KEY:
      return "Enter a valid API key.";

    case AIErrorCode.CONFIGURATION_INACTIVE:
      return "This configuration must be enabled and verified first.";

    case AIErrorCode.ENCRYPTION_FAILED:
    case AIErrorCode.DECRYPTION_FAILED:
      return "Unable to process AI credentials.";

    case AIErrorCode.AI_DISABLED:
      return "AI mentoring is currently disabled.";

    default:
      return "Unable to complete this AI operation.";
  }
}

/**
 * Handle AI-related component and modal interactions.
 */
export async function handleAIInteraction(
  interaction: AIInteraction
): Promise<boolean> {

  const [
    prefix,
    action,
    ownerId,
    parameter
  ] = interaction.customId.split(":");

  if (prefix !== AI_CUSTOM_ID_PREFIX) {

    return false;
  }

  try {

    // Ensure that only the original user
    // can use the interactive component.

    if (interaction.user.id !== ownerId) {

      await interaction.reply({
        content:
          "This interaction belongs to another user.",

        flags: MessageFlags.Ephemeral,

        allowedMentions: {
          parse: []
        }
      });

      return true;
    }

    const discordId =
      interaction.user.id;

    /**
     * Provider selected.
     *
     * A modal must be opened as the initial
     * response to the component interaction.
     */
    if (
      interaction.isStringSelectMenu() &&
      action === "provider"
    ) {

      const selectedProvider =
        interaction.values[0];

      const provider =
        aiConfigurationService
          .getSupportedProviders()
          .find(
            item =>
              item.provider === selectedProvider
          );

      if (!provider) {

        throw new AIError(
          AIErrorCode.PROVIDER_NOT_SUPPORTED,
          "Unsupported provider."
        );
      }

      await interaction.showModal(
        buildAISetupModal(
          discordId,
          provider.provider
        )
      );

      return true;
    }

    /**
     * Configuration selected.
     */
    if (
      interaction.isStringSelectMenu() &&
      action &&
      isConfigurationAction(action)
    ) {

      const configurationId =
        interaction.values[0];

      if (!configurationId) {

        throw new AIError(
          AIErrorCode.CONFIGURATION_NOT_FOUND,
          "Select a configuration."
        );
      }

      if (action === "update") {

        // Ownership is verified by the service when
        // the submitted update is processed.

        await interaction.showModal(
          buildAIUpdateModal(
            discordId,
            configurationId
          )
        );

        return true;
      }

      // Acknowledge the interaction before database work.

      await interaction.deferUpdate();

      switch (action) {

        case "select": {

          await aiConfigurationService.selectConfiguration(
            discordId,
            configurationId
          );

          await interaction.editReply(
            buildAISuccessMessage(
              "✅ Default configuration selected",

              "TARS will use this configuration for your AI-powered features."
            )
          );

          return true;
        }

        case "remove": {

          const configuration =
            await aiConfigurationService.getConfiguration(
              discordId,
              configurationId
            );

          await interaction.editReply(
            buildAIRemovalConfirmation(
              discordId,
              configuration
            )
          );

          return true;
        }

        case "enable": {

          const enabled =
            await aiConfigurationService.enableConfiguration(
              discordId,
              configurationId
            );

          if (!enabled) {

            throw new AIError(
              AIErrorCode.CONFIGURATION_INACTIVE,
              "Configuration cannot be enabled."
            );
          }

          await interaction.editReply(
            buildAISuccessMessage(
              "Configuration enabled",

              "The configuration is pending validation and requires a new connection test."
            )
          );

          return true;
        }

        case "disable": {

          const configuration =
            await aiConfigurationService.disableConfiguration(
              discordId,
              configurationId
            );

          await interaction.editReply(
            buildAIConfigurationResult(
              configuration,

              "Configuration disabled"
            )
          );

          return true;
        }
      }
    }

    /**
     * Handle the submitted setup modal.
     */
    if (
      interaction.isModalSubmit() &&
      action === "create-modal"
    ) {

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral
      });

      const provider =
        aiConfigurationService
          .getSupportedProviders()
          .find(
            item =>
              item.provider === parameter
          );

      if (!provider) {

        throw new AIError(
          AIErrorCode.PROVIDER_NOT_SUPPORTED,
          "Unsupported provider."
        );
      }

      const name =
        interaction.fields.getTextInputValue(
          AI_MODAL_FIELDS.NAME
        );

      const model =
        interaction.fields.getTextInputValue(
          AI_MODAL_FIELDS.MODEL
        );

      const apiKey =
        interaction.fields.getTextInputValue(
          AI_MODAL_FIELDS.API_KEY
        );

      const configuration =
        await aiConfigurationService.createConfiguration(
          discordId,

          {
            name,

            provider: provider.provider,

            model,

            apiKey
          }
        );

      await interaction.editReply(
        buildAIConfigurationResult(
          configuration,

          "✅ Configuration saved"
        )
      );

      return true;
    }

    /**
     * Handle the submitted update modal.
     */
    if (
      interaction.isModalSubmit() &&
      action === "update-modal"
    ) {

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral
      });

      const configurationId = parameter;

      if (!configurationId) {

        throw new AIError(
          AIErrorCode.CONFIGURATION_NOT_FOUND,
          "Configuration is missing."
        );
      }

      const name =
        interaction.fields.getTextInputValue(
          AI_MODAL_FIELDS.NAME
        ).trim();

      const model =
        interaction.fields.getTextInputValue(
          AI_MODAL_FIELDS.MODEL
        ).trim();

      const apiKey =
        interaction.fields.getTextInputValue(
          AI_MODAL_FIELDS.API_KEY
        );

      if (!name && !model && !apiKey) {

        await interaction.editReply({
          content: "No changes were submitted.",

          allowedMentions: {
            parse: []
          }
        });

        return true;
      }

      const configuration =
        await aiConfigurationService.updateConfiguration(
          discordId,

          configurationId,

          {
            ...(name !== "" ? { name } : {}),

            ...(model !== "" ? { model } : {}),

            ...(apiKey !== "" ? { apiKey } : {})
          }
        );

      await interaction.editReply(
        buildAIConfigurationResult(
          configuration,

          "✅ Configuration updated"
        )
      );

      return true;
    }

    /**
     * Confirm removal.
     */
    if (
      interaction.isButton() &&
      action === "confirm-remove"
    ) {

      await interaction.deferUpdate();

      if (!parameter) {

        throw new AIError(
          AIErrorCode.CONFIGURATION_NOT_FOUND,
          "Configuration is missing."
        );
      }

      const removed =
        await aiConfigurationService.removeConfiguration(
          discordId,
          parameter
        );

      if (!removed) {

        throw new AIError(
          AIErrorCode.CONFIGURATION_NOT_FOUND,
          "Configuration is unavailable."
        );
      }

      await interaction.editReply(
        buildAISuccessMessage(
          "✅ Configuration removed",

          "The AI configuration and its stored credentials have been removed."
        )
      );

      return true;
    }

    /**
     * Cancel removal.
     */
    if (
      interaction.isButton() &&
      action === "cancel"
    ) {

      await interaction.update(
        buildAISuccessMessage(
          "Operation cancelled",

          "Your AI configuration has not been removed."
        )
      );

      return true;
    }

    await interaction.reply({
      content:
        "This AI interaction is no longer supported. Run the command again.",

      flags: MessageFlags.Ephemeral
    });

  } catch (error) {

    // Operational metadata only.
    // Never log the submitted interaction or raw error.

    console.warn("[AI Interaction]", {
      action,

      code:
        error instanceof AIError
          ? error.code
          : "UNEXPECTED_ERROR"
    });

    const response = buildAIErrorMessage(
      getSafeAIErrorMessage(error)
    );

    if (interaction.deferred) {

      await interaction.editReply(response);

    } else if (interaction.replied) {

      await interaction.followUp({
        ...response,

        flags: MessageFlags.Ephemeral
      });

    } else {

      await interaction.reply({
        ...response,

        flags: MessageFlags.Ephemeral
      });
    }
  }

  return true;
}
