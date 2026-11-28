/**
 * Client for the LawPrep backend's public API (server/src/routes/public.ts). Content comes
 * back in the shared schema shape, so the sync service validates it with the same Zod
 * schemas the content tools use.
 */
import { env } from '@/config/env';

const TIMEOUT_MS = 25_000;
/** The server accepts at most this many ids per batch request. */
export const BATCH_SIZE = 50;

export class RemoteError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export interface RemoteHeader {
  id: string;
  version: number;
  status: string;
}

export interface RemoteAnnouncement {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  publishAt: string;
  expiresAt: string | null;
}

export interface Manifest {
  serverTime: string;
  examProfiles: unknown[];
  sets: RemoteHeader[];
  cards: RemoteHeader[];
  materials: RemoteHeader[];
  announcements: RemoteAnnouncement[];
}

async function request<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${env.apiUrl}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      // Render's free plan wakes a sleeping server on the first request; 502/503 means "try again shortly".
      const hint =
        res.status === 502 || res.status === 503 ? ' (the server is starting; try again in a minute)' : '';
      throw new RemoteError(`${init.method ?? 'GET'} ${path} failed (${res.status})${hint}`, res.status);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof RemoteError) throw e;
    const aborted = e instanceof Error && e.name === 'AbortError';
    throw new RemoteError(aborted ? 'The server took too long to respond' : 'Could not reach the server');
  } finally {
    clearTimeout(timer);
  }
}

export function chunks<T>(items: readonly T[], size = BATCH_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function batched<T>(path: string, key: string, ids: readonly string[]): Promise<T[]> {
  const out: T[] = [];
  for (const part of chunks(ids)) {
    const res = await request<Record<string, T[]>>(path, { method: 'POST', body: { ids: part } });
    out.push(...(res[key] ?? []));
  }
  return out;
}

export const api = {
  manifest: () => request<Manifest>('/v1/manifest'),
  sets: (ids: readonly string[]) => batched<unknown>('/v1/sets/batch', 'sets', ids),
  cards: (ids: readonly string[]) => batched<unknown>('/v1/cards/batch', 'cards', ids),
  materials: (ids: readonly string[]) => batched<unknown>('/v1/materials/batch', 'materials', ids),
  report: (body: { questionId: string; reason: string; note?: string; appVersion?: string }) =>
    request<{ ok: true }>('/v1/reports', { method: 'POST', body }),
  registerDevice: (body: { token: string; platform: 'android' | 'ios'; appVersion?: string }) =>
    request<{ ok: true }>('/v1/devices', { method: 'POST', body }),
  unregisterDevice: (token: string) =>
    request<{ ok: true }>('/v1/devices/unregister', { method: 'POST', body: { token } }),
};
