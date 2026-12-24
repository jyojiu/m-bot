import {
  AIError,
  AIErrorCode
} from "../errors/index.js";

import type {
  EncryptionKey
} from "./encryption.types.js";

export class EncryptionKeyManager {

  private readonly keys = new Map<number, Buffer>();

  private readonly currentVersion: number;

  constructor(
    env: NodeJS.ProcessEnv = process.env
  ) {

    this.currentVersion = Number(
      env.AI_ENCRYPTION_CURRENT_VERSION
    );

    if (
      !Number.isSafeInteger(this.currentVersion) ||
      this.currentVersion <= 0
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid encryption key version."
      );
    }

    for (const [name, value] of Object.entries(env)) {

      const match = /^AI_ENCRYPTION_KEY_V([1-9]\d*)$/
        .exec(name);

      if (!match || !value) {
        continue;
      }

      const version = Number(match[1]);

      if (!Number.isSafeInteger(version)) {
        throw new AIError(
          AIErrorCode.INVALID_CONFIGURATION,
          "Invalid encryption key version."
        );
      }

      const key = Buffer.from(value, "base64");

      if (
        key.length !== 32 ||
        key.toString("base64") !== value
      ) {
        throw new AIError(
          AIErrorCode.INVALID_CONFIGURATION,
          `Encryption key V${version} must be a valid 32-byte Base64 key.`
        );
      }

      this.keys.set(version, key);
    }

    if (!this.keys.has(this.currentVersion)) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Current encryption key is missing."
      );
    }
  }

  getCurrentKey(): EncryptionKey {

    return {
      version: this.currentVersion,
      key: this.getKey(this.currentVersion)
    };
  }

  getKey(version: number): Buffer {

    const key = this.keys.get(version);

    if (!key) {
      throw new AIError(
        AIErrorCode.DECRYPTION_FAILED,
        `Encryption key version ${version} is unavailable.`
      );
    }

    return Buffer.from(key);
  }

  getCurrentVersion(): number {
    return this.currentVersion;
  }

  getAvailableVersions(): number[] {

    return Array.from(this.keys.keys())
      .sort((a, b) => a - b);
  }
}