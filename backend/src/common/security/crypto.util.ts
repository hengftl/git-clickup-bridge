import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const DEFAULT_SECRET = process.env.ENCRYPTION_KEY || 'gcb_default_secure_encryption_key_32bytes_len!';

function getKey(secretKey?: string): Buffer {
  const secret = secretKey || DEFAULT_SECRET;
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
    // If not matching format, assume plain (e.g. initial dev or unencrypted migration)
    return encryptedPayload;
  }
  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(secretKey), iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function verifyGithubSignature(payloadBuffer: Buffer | string, signatureHeader: string | undefined, secret: string): boolean {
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
