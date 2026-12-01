/** Reading order of concept cards, shared by Home, Learn and the card screen. */
import type { CardView } from '@/db/mappers';
import { SECTIONS, topicsOf } from '@/domain/content/taxonomy';
import type { CardProgress, CardStatus } from '@/repositories/cardProgressRepo';

/** Part by part, then the exam profile's topic order, then title: the order Learn lists them. */
export function inReadingOrder(cards: readonly CardView[]): CardView[] {
  const rank = (c: CardView) => {
    const section = SECTIONS.indexOf(c.section);
    const topic = topicsOf(c.section).indexOf(c.topic);
    return [section, topic < 0 ? 999 : topic] as const;
  };
  return [...cards].sort((a, b) => {
    const [sa, ta] = rank(a);
    const [sb, tb] = rank(b);
    return sa - sb || ta - tb || a.topic.localeCompare(b.topic) || a.title.en.localeCompare(b.title.en);
  });
}

export const statusOf = (progress: Map<string, CardProgress>, cardId: string): CardStatus =>
  progress.get(cardId)?.status ?? 'NEW';

/** The first unread card in reading order, if any. */
export function nextUnread(
  cards: readonly CardView[],
  progress: Map<string, CardProgress>,
  skipId?: string,
): CardView | undefined {
  return inReadingOrder(cards).find((c) => c.id !== skipId && statusOf(progress, c.id) === 'NEW');
}
