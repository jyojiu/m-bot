import {

  AIProvider,
  AIRole,
  AIError,
  AIErrorCode,
  providerRegistry

} from "../src/index.js";

async function main() {

  const providerName =
    process.env.TEST_AI_PROVIDER
      ?.trim()
      .toUpperCase();

  const apiKey =
    process.env.TEST_AI_API_KEY;

  const model =
    process.env.TEST_AI_MODEL?.trim();

  const providerType = Object.values(
    AIProvider
  ).find(
    provider => provider === providerName
  );

  if (!providerType) {

    throw new AIError(
      AIErrorCode.INVALID_CONFIGURATION,
      "Invalid TEST_AI_PROVIDER."
    );
  }

  if (!apiKey) {

    throw new AIError(
      AIErrorCode.INVALID_API_KEY,
      "TEST_AI_API_KEY is missing."
    );
  }

  const provider = providerRegistry.get(
    providerType
  );

  console.log(
    "Registered providers:",
    providerRegistry.getSupportedProviders()
  );

  console.log(
    `\nTesting ${providerType}...`
  );

  const config = {

    provider: providerType,

    model: model ?? "",

    apiKey
  };

  if (!model) {

    if (!provider.listModels) {

      throw new AIError(
        AIErrorCode.PROVIDER_NOT_SUPPORTED,
        "Model discovery is not supported."
      );
    }

    const models = await provider.listModels(
      config
    );

    console.table(

      models.map(item => ({

        id: item.id,

        name: item.name,

        contextWindow: item.contextWindow
      }))
    );

    console.log(
      "\nSet TEST_AI_MODEL to a suitable model ID."
    );

    return;
  }

  console.log("\nTesting connection...");

  const connection =
    await provider.testConnection(config);

  console.log(connection);

  if (!connection.success) {

    process.exitCode = 1;

    return;
  }

  console.log("\nGenerating response...");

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
            "Explain SOLID principles in five short points."
        }

      ],

      options: {
        maxOutputTokens: 1024
      }
    }
  );

  console.log("\nAI Response:\n");

  console.log(response.content);

  console.log("\nToken Usage:");

  console.table(response.usage);

  console.log("\nRequest Details:");

  console.table({

    requestId: response.requestId,

    provider: response.provider,

    model: response.model,

    latencyMs: response.latencyMs,

    finishReason: response.finishReason
  });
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
      "Provider integration test failed."
    );
  }

  process.exitCode = 1;
});