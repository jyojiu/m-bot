export interface EncryptedCredential {
  encryptedApiKey: string;
  encryptionIv: string;
  encryptionAuthTag: string;
  encryptionKeyVersion: number;
}

export interface CredentialContext {
  userId: string;
  configurationId: string;
}

export interface EncryptionKey {
  version: number;
  key: Buffer;
}