
import {
  ActionRowBuilder,
  EmbedBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
  escapeMarkdown
} from "discord.js";

import {
  AIConfigurationStatus,
  AIProvider
} from "@m-bot/ai";

import {
  AI_CUSTOM_ID_PREFIX,
  AI_UI_COLORS,
  AI_MODAL_FIELDS,
  AI_STATUS_LABELS,
  AI_PROVIDER_LABELS,
  AI_CONFIGURATION_LIMITS,
  AI_CONFIGURATION_ACTION_LABELS,
  AI_CONFIGURATION_ACTIONS
} from "../../constants/index.js";

import type {
  AIConfigurationAction
} from "../../constants/index.js";

import type {
  AIProviderOption,
  AIConfigurationSummary,
  AIConfigurationListResult
} from "../../types/index.js";

import {
  showAIConnectionTestMenu
} from "../../interactions/ai/index.js";

/**
 * Build custom IDs containing the interaction owner.
 */
export function buildAICustomId(
  action: string,
  ownerId: string,
  value?: string
): string {

  return [
    AI_CUSTOM_ID_PREFIX,
    action,
    ownerId,
    ...(value !== undefined ? [value] : [])
  ].join(":");
}

/**
 * Validate a configuration action.
 */
export function isConfigurationAction(
  value: string
): value is AIConfigurationAction {

  return AI_CONFIGURATION_ACTIONS.some(
    action => action === value
  );
}

/**
 * Standard AI embed.
 */
function createAIEmbed(
  title: string,
  description: string,
  color: number = AI_UI_COLORS.PRIMARY
) {

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({
      text: "TARS • AI Configuration"
    });
}

/**
 * Get friendly status text.
 */
export function getAIStatusText(
  status: AIConfigurationStatus
): string {

  switch (status) {

    case AIConfigurationStatus.ACTIVE:
      return "✅ Verified";

    case AIConfigurationStatus.PENDING_VALIDATION:
      return "🟡 Pending validation";

    case AIConfigurationStatus.INVALID:
      return "❌ Invalid";

    case AIConfigurationStatus.DISABLED:
      return "⚪ Disabled";

    default:
      return "Unknown";
  }
}

/**
 * Build the provider selection menu.
 */
export function buildAIProviderMenu(
  ownerId: string,
  providers: AIProviderOption[]
) {

  const embed = createAIEmbed(
    "🤖 Configure your AI mentor",

    [
      "Choose your preferred AI provider.",
      "",
      "Use a dedicated API key for TARS.",
      "Your API key will be encrypted before storage.",
      "",
      "The configuration must pass a connection test before use."
    ].join("\n")
  );

  if (!providers.length) {

    return {
      embeds: [
        createAIEmbed(
          "AI providers unavailable",
          "No AI providers are currently supported.",
          AI_UI_COLORS.WARNING
        )
      ],

      components: []
    };
  }

  const menu = new StringSelectMenuBuilder()
    .setCustomId(
      buildAICustomId(
        "provider",
        ownerId
      )
    )
    .setPlaceholder("Select an AI provider")
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      providers.slice(0, 25).map(provider => ({
        label: provider.label,

        value: provider.provider
      }))
    );

  const row =
    new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(menu);

  return {
    embeds: [embed],

    components: [row]
  };
}

/**
 * Build a text input with a modal label.
 */
function buildModalField(
  customId: string,
  label: string,
  required: boolean,
  maxLength: number,
  placeholder?: string,
  description?: string
) {

  const input = new TextInputBuilder()
    .setCustomId(customId)
    .setStyle(TextInputStyle.Short)
    .setRequired(required)
    .setMaxLength(maxLength);

  if (placeholder) {
    input.setPlaceholder(placeholder);
  }

  const component = new LabelBuilder()
    .setLabel(label)
    .setTextInputComponent(input);

  if (description) {
    component.setDescription(description);
  }

  return component;
}

/**
 * Build the new configuration modal.
 */
export function buildAISetupModal(
  ownerId: string,
  provider: AIProvider
): ModalBuilder {

  const modal = new ModalBuilder()
    .setCustomId(
      buildAICustomId(
        "create-modal",
        ownerId,
        provider
      )
    )
    .setTitle(
      `Connect ${AI_PROVIDER_LABELS[provider]}`
    );

  const nameField = buildModalField(
    AI_MODAL_FIELDS.NAME,

    "Configuration name",

    true,

    AI_CONFIGURATION_LIMITS.MAX_NAME_LENGTH,

    "My AI Provider"
  );

  const modelField = buildModalField(
    AI_MODAL_FIELDS.MODEL,

    "Model ID",

    true,

    AI_CONFIGURATION_LIMITS.MAX_MODEL_LENGTH,

    "Enter your provider's model ID"
  );

  const apiKeyField = buildModalField(
    AI_MODAL_FIELDS.API_KEY,

    "API key",

    true,

    AI_CONFIGURATION_LIMITS.MAX_API_KEY_LENGTH,

    "Enter your dedicated API key",

    "Do not reuse a sensitive production API key."
  );

  modal.addLabelComponents(
    nameField,
    modelField,
    apiKeyField
  );

  return modal;
}

/**
 * Display a single saved configuration.
 */
export function buildAIConfigurationResult(
  configuration: AIConfigurationSummary,
  title = "Configuration details"
) {

  const provider =
    AI_PROVIDER_LABELS[configuration.provider];

  const embed = createAIEmbed(
    title,

    "Your saved AI configuration.",

    configuration.status ===
      AIConfigurationStatus.ACTIVE
      ? AI_UI_COLORS.SUCCESS
      : AI_UI_COLORS.PRIMARY
  );

  embed.addFields(
    {
      name: "Name",

      value:
        escapeMarkdown(configuration.name)
    },

    {
      name: "Provider",

      value: provider,

      inline: true
    },

    {
      name: "Status",

      value:
        getAIStatusText(configuration.status),

      inline: true
    },

    {
      name: "Model",

      value:
        escapeMarkdown(configuration.model)
    }
  );

  if (
    configuration.status ===
    AIConfigurationStatus.PENDING_VALIDATION
  ) {
    embed.addFields({
      name: "Next step",

      value:
        "A successful connection test is required before this configuration can be selected."
    });
  }

  return {
    embeds: [embed],

    components: []
  };
}

/**
 * Display all saved configurations.
 */
export function buildAIConfigurationList(
  result: AIConfigurationListResult
) {

  const {
    configurations,
    defaultConfigurationId,
    aiEnabled
  } = result;

  const defaultConfiguration =
    configurations.find(
      item => item.id === defaultConfigurationId
    );

  const embed = createAIEmbed(
    "🧠 Your AI configurations",

    [
      `AI: ${aiEnabled ? "Enabled" : "Disabled"}`,

      `Saved configurations: ${configurations.length}`,

      `Default: ${
        defaultConfiguration
          ? escapeMarkdown(defaultConfiguration.name)
          : "Not selected"
      }`
    ].join("\n")
  );

  if (!configurations.length) {

    embed.addFields({
      name: "Getting started",

      value:
        "No configurations yet. Use `/ai setup` to connect an AI provider."
    });

    return {
      embeds: [embed],

      components: []
    };
  }

  for (const configuration of configurations.slice(0, 10)) {

    const isDefault =
      configuration.id === defaultConfigurationId;

    embed.addFields({
      name: `${
        isDefault ? "⭐ " : ""
      }${escapeMarkdown(configuration.name)}`,

      value: [
        `Provider: ${AI_PROVIDER_LABELS[
          configuration.provider
        ]}`,

        `Model: ${escapeMarkdown(
          configuration.model
        )}`,

        `Status: ${getAIStatusText(
          configuration.status
        )}`
      ].join("\n")
    });
  }

  if (configurations.length > 10) {

    embed.addFields({
      name: "Additional configurations",

      value:
        `${configurations.length - 10} additional configurations are not shown.`
    });
  }

  return {
    embeds: [embed],

    components: []
  };
}

/**
 * Filter configurations for an action.
 */
function filterConfigurations(
  configurations: AIConfigurationSummary[],
  action: AIConfigurationAction
): AIConfigurationSummary[] {

  switch (action) {

    case "select":
      return configurations.filter(
        item =>
          item.status === AIConfigurationStatus.ACTIVE
      );

    case "enable":
      return configurations.filter(
        item =>
          item.status === AIConfigurationStatus.DISABLED
      );

    case "disable":
      return configurations.filter(
        item =>
          item.status !== AIConfigurationStatus.DISABLED
      );
      

    case "update":
    case "remove":
      return configurations;
  }
}

/**
 * Build a configuration selection menu.
 */
export function buildAIConfigurationMenu(
  ownerId: string,

  action: AIConfigurationAction,

  configurations: AIConfigurationSummary[]
) {

  const eligible =
    filterConfigurations(configurations, action);

  const title =
    AI_CONFIGURATION_ACTION_LABELS[action];

  if (!eligible.length) {

    return {
      embeds: [
        createAIEmbed(
          title,

          action === "select"
            ? "No verified configurations are available. A successful connection test is required."
            : "No configurations are available for this action.",

          AI_UI_COLORS.WARNING
        )
      ],

      components: []
    };
  }

  const embed = createAIEmbed(
    title,

    "Select one of your saved AI configurations."
  );

  const menu = new StringSelectMenuBuilder()
    .setCustomId(
      buildAICustomId(action, ownerId)
    )
    .setPlaceholder("Choose a configuration")
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      eligible.slice(0, 25).map(configuration => ({
        label:
          configuration.name.slice(0, 100),

        value:
          configuration.id,

        description: `${
          AI_PROVIDER_LABELS[configuration.provider]
        } • ${
          AI_STATUS_LABELS[configuration.status]
        }`.slice(0, 100)
      }))
    );

  const row =
    new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(menu);

  return {
    embeds: [embed],

    components: [row]
  };
}

/**
 * Build the edit configuration modal.
 *
 * Empty fields preserve existing values.
 * Existing credentials are never prefilled.
 */
export function buildAIUpdateModal(
  ownerId: string,
  configurationId: string
): ModalBuilder {

  const modal = new ModalBuilder()
    .setCustomId(
      buildAICustomId(
        "update-modal",
        ownerId,
        configurationId
      )
    )
    .setTitle("Update AI Configuration");

  const nameField = buildModalField(
    AI_MODAL_FIELDS.NAME,

    "New configuration name",

    false,

    AI_CONFIGURATION_LIMITS.MAX_NAME_LENGTH,

    "Leave blank to keep current name"
  );

  const modelField = buildModalField(
    AI_MODAL_FIELDS.MODEL,

    "New model ID",

    false,

    AI_CONFIGURATION_LIMITS.MAX_MODEL_LENGTH,

    "Leave blank to keep current model"
  );

  const apiKeyField = buildModalField(
    AI_MODAL_FIELDS.API_KEY,

    "New API key",

    false,

    AI_CONFIGURATION_LIMITS.MAX_API_KEY_LENGTH,

    "Leave blank to keep current API key"
  );

  modal.addLabelComponents(
    nameField,
    modelField,
    apiKeyField
  );

  return modal;
}

/**
 * Build a permanent removal confirmation.
 */
export function buildAIRemovalConfirmation(
  ownerId: string,

  configuration: AIConfigurationSummary
) {

  const embed = createAIEmbed(
    "⚠️ Remove AI configuration",

    [
      `Remove **${
        escapeMarkdown(configuration.name)
      }**?`,

      "",

      "The saved credentials will be deleted.",

      "If this is your default configuration, AI mentoring will be disabled until another configuration is selected.",

      "This cannot be undone."
    ].join("\n"),

    AI_UI_COLORS.WARNING
  );

  const confirm = new ButtonBuilder()
    .setCustomId(
      buildAICustomId(
        "confirm-remove",
        ownerId,
        configuration.id
      )
    )
    .setLabel("Remove configuration")
    .setStyle(ButtonStyle.Danger);

  const cancel = new ButtonBuilder()
    .setCustomId(
      buildAICustomId(
        "cancel",
        ownerId
      )
    )
    .setLabel("Cancel")
    .setStyle(ButtonStyle.Secondary);

  const row =
    new ActionRowBuilder<ButtonBuilder>()
      .addComponents(confirm, cancel);

  return {
    embeds: [embed],

    components: [row]
  };
}

/**
 * Generic successful action.
 */
export function buildAISuccessMessage(
  title: string,
  description: string
) {

  return {
    embeds: [
      createAIEmbed(
        title,
        description,
        AI_UI_COLORS.SUCCESS
      )
    ],

    components: []
  };
}

/**
 * Generic error response.
 */
export function buildAIErrorMessage(
  description: string
) {

  return {
    embeds: [
      createAIEmbed(
        "Unable to complete AI operation",

        description,

        AI_UI_COLORS.ERROR
      )
    ],

    components: []
  };
}

/**
 * Display AI preferences.
 */
export function buildAIPreferencesMessage(
  preferences: {
    aiEnabled: boolean;

    contextSharingEnabled: boolean;

    dailyRequestLimit: number;

    defaultConfigurationId: string | null;
  }
) {

  const embed = createAIEmbed(
    "⚙️ AI Preferences",

    "Manage how TARS uses your AI configuration."
  );

  embed.addFields(
    {
      name: "AI mentoring",

      value: preferences.aiEnabled
        ? "Enabled"
        : "Disabled"
    },

    {
      name: "Developer context sharing",

      value: preferences.contextSharingEnabled
        ? "Enabled"
        : "Disabled"
    },

    {
      name: "Daily request limit",

      value:
        String(preferences.dailyRequestLimit)
    },

    {
      name: "Default configuration",

      value:
        preferences.defaultConfigurationId
          ? "Selected"
          : "Not selected"
    }
  );

  return {
    embeds: [embed],

    components: []
  };
}
