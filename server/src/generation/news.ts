/**
 * Current-affairs grounding. A language model's knowledge stops at its training date, so
 * current-affairs questions are written only from recent headlines fetched from public RSS
 * feeds (PIB, The Hindu, Indian Express by default; set NEWS_FEEDS to change them).
 */
import { and, asc, desc, gte, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { XMLParser } from 'fast-xml-parser';

import type { Executor } from '../db/client';
import { newsItems } from '../db/schema';
import { sha256 } from '../lib/hash';

import type { NewsContext } from './prompts';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  cdataPropName: false,
  trimValues: true,
});

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…',
};

export function cleanText(value: unknown, max = 600): string {
  let s =
    typeof value === 'string'
      ? value
      : value && typeof value === 'object'
        ? String((value as Record<string, unknown>)['#text'] ?? '')
        : '';
  s = s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

const asArray = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

function linkOf(item: Record<string, unknown>): string {
  const link = item.link;
  if (typeof link === 'string') return link.trim();
  for (const l of asArray(link as Record<string, unknown> | Record<string, unknown>[])) {
    if (l && typeof l === 'object') {
      const href = l['@_href'];
      if (typeof href === 'string' && (!l['@_rel'] || l['@_rel'] === 'alternate')) return href.trim();
      if (typeof l['#text'] === 'string') return (l['#text'] as string).trim();
    }
  }
  const guid = item.guid;
  if (typeof guid === 'string' && /^https?:/.test(guid)) return guid;
  return '';
}

export interface ParsedNews {
  url: string;
  title: string;
  summary: string | null;
  publishedAt: Date | null;
}

/** Parses an RSS 2.0 or Atom document into headline items. */
export function parseFeed(xml: string): ParsedNews[] {
  const doc = parser.parse(xml) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const items: Record<string, unknown>[] = doc?.rss?.channel
    ? asArray(doc.rss.channel.item)
    : doc?.feed
      ? asArray(doc.feed.entry)
      : doc?.['rdf:RDF']
        ? asArray(doc['rdf:RDF'].item)
        : [];
  const out: ParsedNews[] = [];
  for (const item of items) {
    const title = cleanText(item.title, 300);
    const url = linkOf(item);
    if (!title || !/^https?:\/\//.test(url)) continue;
    const summary = cleanText(
      item.description ?? item.summary ?? item['content:encoded'] ?? item.content,
      600,
    );
    const dateRaw = item.pubDate ?? item.published ?? item.updated ?? item['dc:date'];
    const date = typeof dateRaw === 'string' ? new Date(dateRaw) : null;
    out.push({
      url,
      title,
      summary: summary && summary !== title ? summary : null,
      publishedAt: date && !Number.isNaN(date.getTime()) ? date : null,
    });
  }
  return out;
}

export function sourceName(feedUrl: string): string {
  try {
    const host = new URL(feedUrl).hostname.replace(/^www\./, '');
    const known: Record<string, string> = {
      'pib.gov.in': 'Press Information Bureau',
      'thehindu.com': 'The Hindu',
      'indianexpress.com': 'The Indian Express',
    };
    return known[host] ?? host;
  } catch {
    return 'News feed';
  }
}

export interface RefreshResult {
  feeds: number;
  failed: { url: string; error: string }[];
  fetched: number;
  added: number;
}

/** Fetches every feed and stores new headlines. Failing feeds are reported, not fatal. */
export async function refreshNews(
  db: Executor,
  feeds: readonly string[],
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<RefreshResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const result: RefreshResult = { feeds: feeds.length, failed: [], fetched: 0, added: 0 };
  for (const feed of feeds) {
    try {
      const res = await fetchImpl(feed, {
        headers: {
          'User-Agent': 'LawPrepContentBot/1.0',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = parseFeed(await res.text()).slice(0, 60);
      result.fetched += items.length;
      if (!items.length) continue;
      const rows = items.map((i) => ({
        id: sha256(i.url).slice(0, 24),
        url: i.url,
        title: i.title,
        summary: i.summary,
        source: sourceName(feed),
        publishedAt: i.publishedAt,
      }));
      const inserted = await db
        .insert(newsItems)
        .values(rows)
        .onConflictDoNothing({ target: newsItems.id })
        .returning({ id: newsItems.id });
      result.added += inserted.length;
    } catch (e) {
      result.failed.push({ url: feed, error: e instanceof Error ? e.message : String(e) });
    }
  }
  // Keep the table small: headlines older than 90 days are no longer current affairs.
  await db.delete(newsItems).where(lt(newsItems.fetchedAt, new Date(Date.now() - 90 * 86_400_000)));
  return result;
}

/**
 * Recent headlines for current-affairs questions: unused ones first (newest first), then, if
 * there are not enough, the ones used longest ago, so a quiet news week never blocks a paper.
 */
export async function recentNews(
  db: Executor,
  opts: { maxAgeDays: number; limit: number; now?: Date },
): Promise<NewsContext[]> {
  const since = new Date((opts.now ?? new Date()).getTime() - opts.maxAgeDays * 86_400_000);
  const recent = or(
    gte(newsItems.publishedAt, since),
    and(isNull(newsItems.publishedAt), gte(newsItems.fetchedAt, since)),
  );
  const unused = await db
    .select()
    .from(newsItems)
    .where(and(isNull(newsItems.usedAt), recent))
    .orderBy(desc(newsItems.publishedAt), desc(newsItems.fetchedAt))
    .limit(opts.limit);
  const reused =
    unused.length < opts.limit
      ? await db
          .select()
          .from(newsItems)
          .where(and(isNotNull(newsItems.usedAt), recent))
          .orderBy(asc(newsItems.usedAt))
          .limit(opts.limit - unused.length)
      : [];
  return [...unused, ...reused].map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    source: r.source,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    url: r.url,
  }));
}

export async function markNewsUsed(db: Executor, ids: readonly string[]) {
  if (!ids.length) return;
  await db
    .update(newsItems)
    .set({ usedAt: new Date() })
    .where(inArray(newsItems.id, [...ids]));
}
