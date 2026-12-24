export function getApiKeyLastFour(
  apiKey: string
): string | null {

  if (apiKey.length <= 4) {
    return null;
  }

  return apiKey.slice(-4);
}

export function maskApiKey(
  apiKey: string
): string {

  const lastFour = getApiKeyLastFour(apiKey);

  return maskApiKeyFromLastFour(lastFour);
}

export function maskApiKeyFromLastFour(
  lastFour?: string | null
): string {

  if (!lastFour || lastFour.length !== 4) {
    return "••••••••••••";
  }

  return `••••••••••••${lastFour}`;
}