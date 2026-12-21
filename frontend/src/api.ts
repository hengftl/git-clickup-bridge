export const API_BASE = '/api';
const API_TOKEN_STORAGE_KEY = 'gcb_api_token';

let onUnauthorizedCallback: (() => void) | null = null;

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorizedCallback = fn;
}

export function getStoredApiToken(): string {
  try {
    return localStorage.getItem(API_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredApiToken(token: string) {
  try {
    if (token) {
      localStorage.setItem(API_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(API_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

export function linkAccountUrl(login?: string): string {
  return `${API_BASE}/auth/github?intent=link${login ? `&login=${encodeURIComponent(login)}` : ''}`;
}

export async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredApiToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    onUnauthorizedCallback?.();
    throw new Error('Please sign in again.');
  }

  if (!res.ok) {
    const err = await res.text();
    let message = err;
    try {
      const parsed = JSON.parse(err);
      const detail = Array.isArray(parsed?.message) ? parsed.message.join(', ') : parsed?.message;
      if (detail) message = `${detail} (HTTP ${res.status})`;
    } catch {
      // Keep raw response text
    }
    throw new Error(message || `Request failed (HTTP ${res.status})`);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}
