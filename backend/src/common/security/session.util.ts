import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';

export const SESSION_COOKIE = 'gcb_session';
export const OAUTH_STATE_COOKIE = 'gcb_oauth_state';

const DEV_SESSION_SECRET = 'gcb-dev-session-secret-do-not-use-in-production';

/**
 * Secret for signing session tokens: JWT_SECRET, else one derived from ENCRYPTION_KEY (which
 * production already requires). Deliberately no new required setting, so a missing value
 * can't stop the server from starting.
 */
export function sessionSecret(): string {
  const explicit = process.env.JWT_SECRET?.trim();
  if (explicit) return explicit;

  const encryptionKey = process.env.ENCRYPTION_KEY?.trim();
  if (encryptionKey) {
    return crypto.createHmac('sha256', encryptionKey).update('gcb-session-v1').digest('hex');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET or ENCRYPTION_KEY must be set to sign sessions in production.');
  }
  return DEV_SESSION_SECRET;
}

export function sessionTtlSeconds(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS) || 24 * 7;
  return Math.max(1, hours) * 3600;
}

const jwt = () => new JwtService({ secret: sessionSecret() });

export function signSession(userId: string): string {
  return jwt().sign({ sub: userId }, { expiresIn: sessionTtlSeconds(), algorithm: 'HS256' });
}

/** The user ID from a valid, unexpired session token, or null. */
export function verifySession(token: string | undefined): string | null {
  if (!token) return null;
  try {
    const payload = jwt().verify<{ sub?: string }>(token, { algorithms: ['HS256'] });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header || '').split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

/** Secure cookies whenever the dashboard is served over HTTPS (or in production). */
function useSecureCookies(): boolean {
  return (
    process.env.NODE_ENV === 'production' || (process.env.APP_URL || '').trim().startsWith('https://')
  );
}

/**
 * A Set-Cookie value. HttpOnly keeps it away from page scripts; SameSite=Lax means other sites
 * can't make the browser send it with their POST/PATCH requests (CSRF).
 */
export function buildCookie(name: string, value: string, maxAgeSeconds: number, path = '/'): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${path}`,
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (useSecureCookies()) parts.push('Secure');
  return parts.join('; ');
}

export function clearCookie(name: string, path = '/'): string {
  return buildCookie(name, '', 0, path);
}
