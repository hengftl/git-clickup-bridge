import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const DEV_FALLBACK_SECRET = 'gcb_dev_only_fallback_encryption_key_do_not_use_in_prod!';

export function assertEncryptionKeyConfigured(): void {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = process.env.ENCRYPTION_KEY?.trim();

  if (isProd && (!configured || configured.length < 16 || configured.startsWith('change_me'))) {
    throw new Error(
      'ENCRYPTION_KEY must be set to a strong secret (>= 16 chars) when NODE_ENV=production.',
    );
  }
}

function getKey(secretKey?: string): Buffer {
  const secret = secretKey || process.env.ENCRYPTION_KEY?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ENCRYPTION_KEY is required in production.');
    }
    return crypto.createHash('sha256').update(DEV_FALLBACK_SECRET).digest();
  }
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptSecret(plainText: string, secretKey?: string): string {
  if (!plainText) return '';
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(secretKey), iv);

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  // Format: iv:authTag:encryptedContent
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptSecret(encryptedPayload: string, secretKey?: string): string {
  if (!encryptedPayload) return '';
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    // Allow legacy plaintext values only outside production
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Invalid encrypted secret format.');
    }
    return encryptedPayload;
  }
  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(secretKey), iv);
  decipher.setAuthTag(authTag);

  try {
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    // AES-GCM reports a wrong key as "Unsupported state or unable to authenticate data"
    throw new SecretDecryptionError();
  }
}

/** A stored secret can't be decrypted, almost always because ENCRYPTION_KEY changed since it was saved. */
export class SecretDecryptionError extends Error {
  constructor() {
    super(
      'A stored secret could not be decrypted. ENCRYPTION_KEY has probably changed since it was saved; enter the secret again.',
    );
    this.name = 'SecretDecryptionError';
  }
}

export function verifyGithubSignature(
  payloadBuffer: Buffer | string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const hmac = crypto.createHmac('sha256', secret);
  const payload = Buffer.isBuffer(payloadBuffer) ? payloadBuffer : Buffer.from(payloadBuffer);
  const digest = 'sha256=' + hmac.update(payload).digest('hex');

  const checksum = Buffer.from(digest, 'utf8');
  const signature = Buffer.from(signatureHeader, 'utf8');

  if (checksum.length !== signature.length) {
    return false;
  }
  return crypto.timingSafeEqual(checksum, signature);
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
