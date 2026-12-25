import { apiLang } from './telegram';
import type { Tokens } from './types';

const BASE = (import.meta.env.VITE_API_URL ?? '/api/v1').replace(/\/$/, '');
const TOKENS_KEY = 'falaq.tokens';

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const tokenStore = {
  get(): Tokens | null {
    try {
      return JSON.parse(localStorage.getItem(TOKENS_KEY) ?? 'null');
    } catch {
      return null;
    }
  },
  set(tokens: Tokens | null) {
    if (tokens) localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
    else localStorage.removeItem(TOKENS_KEY);
  },
};

let onSignedOut: () => void = () => {};
export const setSignedOutHandler = (fn: () => void) => (onSignedOut = fn);

async function raw<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        'x-lang': apiLang(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    throw new ApiError(res.status, body?.message ?? 'Something went wrong', body?.code, body?.details);
  }
  return (body?.data ?? null) as T;
}

/** Refresh runs once even when several requests get 401 at the same time (rotation). */
let refreshing: Promise<Tokens | null> | null = null;
function refresh(): Promise<Tokens | null> {
  refreshing ??= (async () => {
    const current = tokenStore.get();
    if (!current) return null;
    try {
      const next = await raw<Tokens>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      tokenStore.set(next);
      return next;
    } catch {
      tokenStore.set(null);
      onSignedOut();
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const init: RequestInit = {
    method: options.method ?? 'GET',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  };
  const token = options.auth === false ? undefined : tokenStore.get()?.accessToken;
  try {
    return await raw<T>(path, init, token);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && token) {
      const next = await refresh();
      if (next) return raw<T>(path, init, next.accessToken);
    }
    throw err;
  }
}
