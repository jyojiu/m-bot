
import {

  AIError,

  AIErrorCode

} from "@m-bot/ai";

import {

  MentorRequestError

} from "../services/mentor.service.js";

export function getAIErrorMessage(
  error: unknown
): string {

  if (error instanceof MentorRequestError) {

    return error.message;
  }

  if (!(error instanceof AIError)) {

    return "Something went wrong. Please try again later.";
  }

  switch (error.code) {

    case AIErrorCode.AI_DISABLED:

      return [
        "AI features are currently disabled.",
        "Use `/ai setup` to configure your AI provider,",
        "then `/ai test` and `/ai select`."
      ].join("\n");

    case AIErrorCode.DEFAULT_CONFIGURATION_NOT_SET:

      return "No default configuration selected. Use `/ai select`.";

    case AIErrorCode.CONFIGURATION_NOT_FOUND:

      return "Your AI configuration could not be found. Check `/ai configurations`.";

    case AIErrorCode.CONFIGURATION_INACTIVE:

      return "Your AI configuration is inactive. Check `/ai configurations` and run `/ai test`.";

    case AIErrorCode.INVALID_API_KEY:

      return "Your provider rejected the API key. Update it using `/ai update`.";

    case AIErrorCode.CREDENTIAL_NOT_FOUND:

      return "AI credentials are missing. Update your configuration using `/ai update`.";

    case AIErrorCode.DECRYPTION_FAILED:

      return "Unable to access stored AI credentials. Contact the bot administrator.";

    case AIErrorCode.MODEL_NOT_FOUND:

      return "The configured AI model is unavailable. Choose another model using `/ai update`.";

    case AIErrorCode.PROVIDER_NOT_SUPPORTED:

      return "This AI provider is not currently supported.";

    case AIErrorCode.PERMISSION_DENIED:

      return "Your API key does not have the required provider permissions.";

    case AIErrorCode.INSUFFICIENT_QUOTA:

      return "Your AI provider account has insufficient quota.";

    case AIErrorCode.DAILY_LIMIT_EXCEEDED:

      return "You have reached your daily TARS AI request limit.";

    case AIErrorCode.CONCURRENT_LIMIT_EXCEEDED:

      return "You have too many active AI requests. Please wait for one to finish.";

    case AIErrorCode.RATE_LIMIT_EXCEEDED:

      return "Your AI provider has reached its rate limit. Please try again later.";

    case AIErrorCode.REQUEST_TIMEOUT:

      return "Your AI provider took too long to respond. Please try again.";

    case AIErrorCode.REQUEST_CANCELLED:

      return "The AI request was cancelled.";

    case AIErrorCode.PROVIDER_UNAVAILABLE:

      return "Your AI provider is temporarily unavailable.";

    case AIErrorCode.CONTENT_FILTERED:

      return "The provider declined to generate a response. Try rephrasing your technical question.";

    case AIErrorCode.CONTEXT_LENGTH_EXCEEDED:

      return "Your question is too large for the selected model. Try a shorter question.";

    case AIErrorCode.DUPLICATE_REQUEST:

      return "This request has already been submitted.";

    case AIErrorCode.INVALID_RESPONSE:

      return "The AI provider returned an invalid or empty response.";

    case AIErrorCode.INVALID_REQUEST:

      return "Your AI request is invalid. Please check your question.";

    case AIErrorCode.INVALID_CONFIGURATION:

      return "There is a problem with your AI configuration.";

    default:

      return "Unable to generate an AI response at the moment.";
  }
}
