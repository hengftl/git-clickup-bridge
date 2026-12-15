export declare function encryptSecret(plainText: string, secretKey?: string): string;
export declare function decryptSecret(encryptedPayload: string, secretKey?: string): string;
export declare function verifyGithubSignature(payloadBuffer: Buffer | string, signatureHeader: string | undefined, secret: string): boolean;
