import { useRouter } from 'expo-router';
import { Fragment } from 'react';

import { useQuery } from '@/db/useQuery';
import {
  SECTION_LABELS,
  SECTIONS,
  topicLabel,
  topicsOf,
  type SectionId,
  type TopicId,
} from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { cardProgressRepo } from '@/repositories/cardProgressRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { Card, EmptyState, ListRow, Screen, SectionTitle } from '@/ui';

export function LearnScreen() {
  const router = useRouter();
  const data = useQuery(() => {
    const cards = contentRepo.listCards();
    const materials = contentRepo.listMaterials();
    const progress = cardProgressRepo.all();
    const byTopic = new Map<TopicId, { total: number; read: number; notes: number }>();
    const entry = (topic: TopicId) => {
      const e = byTopic.get(topic) ?? { total: 0, read: 0, notes: 0 };
      byTopic.set(topic, e);
      return e;
    };
    const sectionOf = new Map<TopicId, SectionId>();
    for (const c of [...cards, ...materials]) sectionOf.set(c.topic, c.section);
    for (const c of cards) {
      const e = entry(c.topic);
      e.total += 1;
      if ((progress.get(c.id)?.status ?? 'NEW') !== 'NEW') e.read += 1;
    }
    for (const m of materials) entry(m.topic).notes += 1;
    return { byTopic, sectionOf, total: cards.length + materials.length };
  }, []);

  return (
    <Screen title={t('tab.learn')} subtitle={t('learn.subtitle')}>
      {data.total === 0 ? (
        <EmptyState icon="book-open-page-variant-outline" title={t('learn.noCards')} />
      ) : null}
      {SECTIONS.map((section) => {
        // Profile topics in order, then any other topic that has cards or notes in this part.
        const known = topicsOf(section).filter((topic) => data.byTopic.has(topic));
        const extra = [...data.sectionOf.entries()]
          .filter(([topic, s]) => s === section && !known.includes(topic))
          .map(([topic]) => topic);
        const topics = [...known, ...extra];
        if (topics.length === 0) return null;
        return (
          <Fragment key={section}>
            <SectionTitle title={`${SECTION_LABELS[section].part} · ${SECTION_LABELS[section].title}`} />
            <Card list>
              {topics.map((topic) => {
                const p = data.byTopic.get(topic)!;
                return (
                  <ListRow
                    key={topic}
                    icon={
                      p.total && p.read === p.total
                        ? 'check-circle-outline'
                        : 'book-open-page-variant-outline'
                    }
                    iconColor={p.total && p.read === p.total ? 'success' : 'textMuted'}
                    title={topicLabel(topic)}
                    subtitle={
                      p.notes
                        ? t('learn.cardsAndNotes', { read: p.read, total: p.total, notes: p.notes })
                        : t('learn.cards', { read: p.read, total: p.total })
                    }
                    onPress={() => router.push(`/topic/${topic}`)}
                  />
                );
              })}
            </Card>
          </Fragment>
        );
      })}
    </Screen>
  );
}
