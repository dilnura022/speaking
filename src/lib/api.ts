import type { ApiError } from './types';

const BASE = '';
const KEY = 'suTk';

let token: string | null = null;

export function loadToken(): string | null {
  try {
    token = localStorage.getItem(KEY);
  } catch {}
  return token;
}

export function hasToken(): boolean {
  return !!token;
}

export function setToken(t: string | null) {
  token = t;
  try {
    if (t) localStorage.setItem(KEY, t);
    else localStorage.removeItem(KEY);
  } catch {}
}

export async function api<T = any>(
  path: string,
  opts: { method?: string; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  let r: Response;
  try {
    r = await fetch(BASE + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
  } catch {
    throw { error: 'x' } as ApiError;
  }
  const j = await r.json().catch(() => null);
  if (!j) throw { error: 'x', status: r.status } as ApiError;
  if (!r.ok) throw { ...j, status: r.status } as ApiError;
  return j as T;
}


export async function apiBlob(path: string): Promise<Blob> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + path, { headers });
  if (!r.ok) throw { error: 'x', status: r.status } as ApiError;
  return r.blob();
}