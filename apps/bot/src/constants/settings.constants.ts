import type { SettingsField } from "../types/index.js";

export const SETTINGS_CUSTOM_ID_PREFIX = "settings";

export const SETTINGS_FIELDS: {
  label: string;
  value: SettingsField;
  description: string;
  emoji: string;
}[] = [
  {
    label: "Experience Level",
    value: "experienceLevel",
    description: "Update your programming experience",
    emoji: "🌱"
  },
  {
    label: "Programming Languages",
    value: "preferredLanguages",
    description: "Manage preferred languages",
    emoji: "💻"
  },
  {
    label: "Technical Interests",
    value: "interests",
    description: "Manage technical interests",
    emoji: "🧠"
  },
  {
    label: "Learning Goals",
    value: "learningGoals",
    description: "Update your learning objectives",
    emoji: "🎯"
  },
  {
    label: "Daily Commitment",
    value: "dailyLearningMinutes",
    description: "Adjust your daily learning time",
    emoji: "⏳"
  },
  {
    label: "Timezone",
    value: "timezone",
    description: "Configure your local timezone",
    emoji: "🌍"
  }
];

export const SUPPORTED_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Asia/Karachi",
  "Asia/Dhaka",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Australia/Sydney",
  "Pacific/Auckland",
  "Africa/Johannesburg"
] as const;