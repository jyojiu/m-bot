import {
  randomBytes,
  createCipheriv,
  createDecipheriv
} from "node:crypto";

import {
  AIError,
  AIErrorCode
} from "../errors/index.js";

import {
  EncryptionKeyManager
} from "./key-manager.js";

import type {
  EncryptedCredential,
  CredentialContext
} from "./encryption.types.js";

export class EncryptionService {

  private readonly algorithm = "aes-256-gcm";

  private readonly ivLength = 12;

  private readonly authTagLength = 16;

  constructor(
    private readonly keyManager: EncryptionKeyManager
  ) {}

  private buildAAD(
    context: CredentialContext
  ): Buffer {

    if (
      !context.userId?.trim() ||
      !context.configurationId?.trim()
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid credential context."
      );
    }

    return Buffer.from(
      JSON.stringify([
        "m-bot",
        "ai-credential",
        context.userId,
        context.configurationId
      ]),
      "utf8"
    );
  }

  encrypt(
    plaintext: string,
    context: CredentialContext
  ): EncryptedCredential {

    if (
      typeof plaintext !== "string" ||
      !plaintext.trim() ||
      Buffer.byteLength(plaintext, "utf8") > 8192
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid credential."
      );
    }

    const aad = this.buildAAD(context);

    const { key, version } =
      this.keyManager.getCurrentKey();

    try {

      const iv = randomBytes(this.ivLength);

      const cipher = createCipheriv(
        this.algorithm,
        key,
        iv,
        {
          authTagLength: this.authTagLength
        }
      );

      cipher.setAAD(aad);

      const encrypted = Buffer.concat([
        cipher.update(plaintext, "utf8"),
        cipher.final()
      ]);

      const authTag = cipher.getAuthTag();

      return {
        encryptedApiKey:
          encrypted.toString("base64"),

        encryptionIv:
          iv.toString("base64"),

        encryptionAuthTag:
          authTag.toString("base64"),

        encryptionKeyVersion:
          version
      };

    } catch {

      throw new AIError(
        AIErrorCode.ENCRYPTION_FAILED,
        "Unable to encrypt credential."
      );

    } finally {

      key.fill(0);
    }
  }

  decrypt(
    credential: EncryptedCredential,
    context: CredentialContext
  ): string {

    const aad = this.buildAAD(context);

    const key = this.keyManager.getKey(
      credential.encryptionKeyVersion
    );

    try {

      const iv = Buffer.from(
        credential.encryptionIv,
        "base64"
      );

      const authTag = Buffer.from(
        credential.encryptionAuthTag,
        "base64"
      );

      const encrypted = Buffer.from(
        credential.encryptedApiKey,
        "base64"
      );

      if (
        iv.length !== this.ivLength ||
        authTag.length !== this.authTagLength ||
        encrypted.length === 0 ||
        encrypted.length > 8192
      ) {
        throw new Error(
          "Invalid encrypted credential."
        );
      }

      const decipher = createDecipheriv(
        this.algorithm,
        key,
        iv,
        {
          authTagLength: this.authTagLength
        }
      );

      decipher.setAAD(aad);

      decipher.setAuthTag(authTag);

      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
      ]);

      try {
        return decrypted.toString("utf8");
      } finally {
        decrypted.fill(0);
      }

    } catch {

      throw new AIError(
        AIErrorCode.DECRYPTION_FAILED,
        "Unable to decrypt or authenticate credential."
      );

    } finally {

      key.fill(0);
    }
  }

  needsRotation(
    credential: EncryptedCredential
  ): boolean {

    return (
      credential.encryptionKeyVersion !==
      this.keyManager.getCurrentVersion()
    );
  }

  rotate(
    credential: EncryptedCredential,
    context: CredentialContext
  ): EncryptedCredential {

    if (!this.needsRotation(credential)) {
      return credential;
    }

    const plaintext = this.decrypt(
      credential,
      context
    );

    return this.encrypt(
      plaintext,
      context
    );
  }
}