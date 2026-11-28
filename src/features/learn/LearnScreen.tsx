import { useRouter } from 'expo-router';

import { useQuery } from '@/db/useQuery';
import {
  SECTION_LABELS,
  SECTIONS,
  TOPIC_LABELS,
  TOPICS_BY_SECTION,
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
    const progress = cardProgressRepo.all();
    const byTopic = new Map<TopicId, { total: number; read: number }>();
    for (const c of cards) {
      const entry = byTopic.get(c.topic) ?? { total: 0, read: 0 };
      entry.total += 1;
      if ((progress.get(c.id)?.status ?? 'NEW') !== 'NEW') entry.read += 1;
      byTopic.set(c.topic, entry);
    }
    return { byTopic, total: cards.length };
  }, []);

  return (
    <Screen title={t('tab.learn')} subtitle={t('learn.subtitle')}>
      {data.total === 0 ? (
        <EmptyState icon="book-open-page-variant-outline" title={t('learn.noCards')} />
      ) : null}
      {SECTIONS.map((section) => {
        const topics = TOPICS_BY_SECTION[section].filter((topic) => data.byTopic.has(topic));
        if (topics.length === 0) return null;
        return (
          <Card key={section}>
            <SectionTitle title={`${SECTION_LABELS[section].part} · ${SECTION_LABELS[section].title}`} />
            {topics.map((topic) => {
              const p = data.byTopic.get(topic)!;
              return (
                <ListRow
                  key={topic}
                  icon={p.read === p.total ? 'check-circle-outline' : 'book-open-variant'}
                  title={TOPIC_LABELS[topic]}
                  subtitle={t('learn.cards', { read: p.read, total: p.total })}
                  onPress={() => router.push(`/topic/${topic}`)}
                />
              );
            })}
          </Card>
        );
      })}
    </Screen>
  );
}
