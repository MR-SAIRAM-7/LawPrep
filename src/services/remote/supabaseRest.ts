/**
 * Minimal read-only client for Supabase's REST API (PostgREST) using the anon key.
 * Row Level Security decides what is visible: published, released content only.
 * `supabase-js` is added later only if login backup (Phase 3) needs Auth.
 */
import { env } from '@/config/env';

const PAGE_SIZE = 500;

export class RemoteError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

function headers(extra: Record<string, string> = {}) {
  return {
    apikey: env.supabaseAnonKey,
    Authorization: `Bearer ${env.supabaseAnonKey}`,
    Accept: 'application/json',
    ...extra,
  };
}

async function get<T>(path: string, init: { range?: [number, number] } = {}): Promise<T[]> {
  const res = await fetch(`${env.supabaseUrl}/rest/v1/${path}`, {
    headers: headers(init.range ? { Range: `${init.range[0]}-${init.range[1]}`, 'Range-Unit': 'items' } : {}),
  });
  if (!res.ok) throw new RemoteError(`GET ${path.split('?')[0]} failed (${res.status})`, res.status);
  return (await res.json()) as T[];
}

/** Fetches every row of a query, page by page. */
async function getAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await get<T>(path, { range: [from, from + PAGE_SIZE - 1] });
    out.push(...page);
    if (page.length < PAGE_SIZE) return out;
  }
}

const inList = (ids: readonly string[]) => `in.(${ids.map((id) => `"${id}"`).join(',')})`;

// Remote row shapes (snake_case, as in supabase/migrations).
export interface RemoteSetHeader {
  id: string;
  version: number;
  status: string;
}

export interface RemoteSet extends RemoteSetHeader {
  title: string;
  kind: string;
  section: string | null;
  exam: string | null;
  year: number | null;
  level: string | null;
  shift: number | null;
  exam_profile_id: string | null;
  duration_min: number | null;
  release_at: string;
}

export interface RemoteQuestion {
  id: string;
  set_id: string;
  position: number;
  section: string;
  topic: string;
  subtopic: string | null;
  difficulty: string | null;
  question: { en: string; te?: string };
  passage: { id: string; title?: string; text: { en: string; te?: string } } | null;
  match: { left: { en: string; te?: string }[]; right: { en: string; te?: string }[] } | null;
  options: { key: string; text: { en: string; te?: string } }[];
  correct_key: string;
  explanation: { en: string; te?: string } | null;
  source: string | null;
  law_version_note: string | null;
  review_status: string;
  version: number;
}

export interface RemoteCard {
  id: string;
  version: number;
  status: string;
  data: unknown;
}

export interface RemoteProfile {
  id: string;
  version: number;
  data: unknown;
}

export interface RemoteAnnouncement {
  id: number;
  title: string;
  body: string | null;
  link: string | null;
  publish_at: string;
  expires_at: string | null;
}

export const supabaseRest = {
  setHeaders: () => get<RemoteSetHeader>('question_sets?select=id,version,status&order=id'),
  sets: (ids: readonly string[]) => get<RemoteSet>(`question_sets?select=*&id=${inList(ids)}`),
  questionsForSet: (setId: string) =>
    getAll<RemoteQuestion>(`questions?select=*&set_id=eq.${encodeURIComponent(setId)}&order=position`),
  cardHeaders: () => get<RemoteSetHeader>('concept_cards?select=id,version,status&order=id'),
  cards: (ids: readonly string[]) =>
    get<RemoteCard>(`concept_cards?select=id,version,status,data&id=${inList(ids)}`),
  examProfiles: () => get<RemoteProfile>('exam_profiles?select=id,version,data'),
  announcements: () => get<RemoteAnnouncement>('announcements?select=*&order=publish_at.desc&limit=5'),
};
