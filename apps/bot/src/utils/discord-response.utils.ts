
import {

  AttachmentBuilder,

  escapeMarkdown

} from "discord.js";

import { Buffer } from "node:buffer";

import {

  AIFinishReason

} from "@m-bot/ai";

import type {

  AIResponse

} from "@m-bot/ai";

import {

  MENTOR_CONSTANTS

} from "../constants/index.js";

export interface FormattedAIResponse {

  content: string;

  files?: AttachmentBuilder[];

  allowedMentions: {
    parse: [];
  };
}

export function formatAIResponse(
  response: AIResponse<string>
): FormattedAIResponse {

  const answer = response.content.trim();

  const latencySeconds =
    (response.latencyMs / 1000)
      .toFixed(2);

  const provider =
    escapeMarkdown(response.provider);

  const model =
    escapeMarkdown(
      response.model.slice(0, 150)
    );

  const totalTokens =
    response.usage.totalTokens;

  const metadata = [

    provider,

    model,

    `${latencySeconds}s`,

    totalTokens !== null
      ? `${totalTokens} tokens`
      : null

  ]

    .filter(Boolean)

    .join(" • ");

  const header = [

    "**🤖 TARS — AI Mentor**",

    `-# ${metadata}`

  ].join("\n");

  const warning =
    response.finishReason ===
      AIFinishReason.LENGTH

      ? "\n\n⚠️ The model reached its output limit. The answer may be incomplete."

      : "";

  const inlineContent = [

    header,

    warning,

    "",

    answer

  ].filter(Boolean).join("\n");

  // Short responses can be displayed directly.

  if (
    inlineContent.length <=
    MENTOR_CONSTANTS.MAX_INLINE_RESPONSE_LENGTH
  ) {

    return {

      content: inlineContent,

      allowedMentions: {
        parse: []
      }
    };
  }

  // Preserve long answers and complete code blocks
  // inside a downloadable Markdown document.

  const document = [

    "# TARS — AI Mentor",

    "",

    `Provider: ${response.provider}`,

    `Model: ${response.model}`,

    `Latency: ${latencySeconds} seconds`,

    warning,

    "",

    "---",

    "",

    answer

  ].join("\n");

  const attachment = new AttachmentBuilder(

    Buffer.from(document, "utf8"),

    {
      name: "tars-answer.md"
    }
  );

  return {

    content: [

      header,

      warning,

      "",

      "Your answer is ready. The complete explanation and code examples are attached below."

    ].filter(Boolean).join("\n"),

    files: [attachment],

    allowedMentions: {
      parse: []
    }
  };
}
