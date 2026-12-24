const REDACTED = "[REDACTED]";

const SENSITIVE_FIELDS = new Set([
  "apikey",
  "encryptedapikey",
  "authorization",
  "proxyauthorization",
  "xapikey",
  "xgoogapikey",
  "token",
  "accesstoken",
  "refreshtoken",
  "password",
  "secret",
  "masterkey",
  "encryptionkey",
  "encryptioniv",
  "encryptionauthtag",
  "cookie",
  "setcookie",
  "headers",
  "credentials",
  "request",
  "response",
  "body",
  "messages",
  "prompt",
  "content",
  "config"
]);

function isSensitiveField(
  key: string
): boolean {

  const normalized = key
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  return (
    SENSITIVE_FIELDS.has(normalized) ||
    normalized.endsWith("apikey") ||
    normalized.endsWith("token") ||
    normalized.endsWith("secret") ||
    normalized.startsWith("aiencryptionkey")
  );
}

export function sanitizeLog(
  input: unknown,
  secrets: readonly string[] = []
): unknown {

  const visited = new WeakSet<object>();

  function sanitize(
    value: unknown,
    depth: number
  ): unknown {

    if (depth > 10) {
      return "[MAX_DEPTH]";
    }

    if (typeof value === "string") {

      let sanitized = value;

      for (const secret of secrets) {

        if (secret.length > 0) {
          sanitized = sanitized
            .split(secret)
            .join(REDACTED);
        }
      }

      return sanitized.replace(
        /\bBearer\s+[^\s,;]+/gi,
        "Bearer [REDACTED]"
      );
    }

    if (
      value === null ||
      typeof value !== "object"
    ) {
      return value;
    }

    if (value instanceof Error) {

      return {
        name: "Error",
        message: "[ERROR_DETAILS_REDACTED]"
      };
    }

    if (Buffer.isBuffer(value)) {
      return "[BUFFER_REDACTED]";
    }

    if (visited.has(value)) {
      return "[CIRCULAR]";
    }

    visited.add(value);

    if (Array.isArray(value)) {

      return value.map(
        item => sanitize(item, depth + 1)
      );
    }

    const prototype = Object.getPrototypeOf(value);

    if (
      prototype !== Object.prototype &&
      prototype !== null
    ) {
      return "[OBJECT_REDACTED]";
    }

    const result: Record<string, unknown> =
      Object.create(null);

    for (
      const [key, descriptor]
      of Object.entries(
        Object.getOwnPropertyDescriptors(value)
      )
    ) {

      result[key] =
        isSensitiveField(key) ||
        !("value" in descriptor)

          ? REDACTED

          : sanitize(
              descriptor.value,
              depth + 1
            );
    }

    return result;
  }

  return sanitize(input, 0);
}