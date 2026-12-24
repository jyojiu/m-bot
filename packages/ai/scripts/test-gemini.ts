import {
  AIProvider,
  AIRole,
  AIError,
  providerRegistry
} from "../src/index.js";

async function main() {

  const apiKey =
    process.env.TEST_GEMINI_API_KEY;

  const model =
    process.env.TEST_GEMINI_MODEL?.trim();

  if (!apiKey) {

    throw new Error(
      "TEST_GEMINI_API_KEY is missing."
    );
  }

  const provider = providerRegistry.get(
    AIProvider.GOOGLE
  );

  console.log("Testing Gemini provider...");

  const models = await provider.listModels!({

    provider: AIProvider.GOOGLE,

    model: model ?? "",

    apiKey
  });

  console.log("\nAvailable models:");

  console.table(

    models.map(item => ({

      id: item.id,

      name: item.name,

      contextWindow: item.contextWindow
    }))
  );

  if (!model) {

    console.log(
      "\nSet TEST_GEMINI_MODEL to a model ID from the list."
    );

    return;
  }

  if (!models.some(item => item.id === model)) {

    throw new Error(
      "Selected model was not found in the model list."
    );
  }

  const config = {

    provider: AIProvider.GOOGLE,

    model,

    apiKey
  };

  console.log("\nTesting connection...");

  const connection = await provider.testConnection(
    config
  );

  console.log(connection);

  if (!connection.success) {

    process.exitCode = 1;

    return;
  }

  console.log("\nGenerating AI response...");

  const response = await provider.generate(

    config,

    {
      messages: [
        {
          role: AIRole.SYSTEM,

          content:
            "You are TARS, a software engineering mentor."
        },
        {
          role: AIRole.USER,

          content:
            "Explain dependency injection in 3 sentences."
        }
      ],

      options: {

        maxOutputTokens: 1024
      }
    }
  );

  console.log("\nAI Response:");

  console.log(response.content);

  console.log("\nUsage:");

  console.table(response.usage);

  console.log(
    `\nLatency: ${response.latencyMs} ms`
  );
}

main().catch(error => {

  if (error instanceof AIError) {

    console.error({

      code: error.code,

      message: error.message,

      provider: error.provider,

      statusCode: error.statusCode
    });

  } else {

    console.error(
      "Gemini integration test failed."
    );
  }

  process.exitCode = 1;
});