import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert } from 'react-native';

import { learningConfig } from '@/config/learning';
import { useQuery } from '@/db/useQuery';
import {
  SECTION_LABELS,
  SECTIONS,
  TOPIC_LABELS,
  type SectionId,
  type TopicId,
} from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { attemptRepo } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { metaRepo } from '@/repositories/metaRepo';
import { sessionService, type PracticeSource } from '@/services/sessionService';
import { Button, Card, ChipGroup, ListRow, Screen, SectionTitle, Text } from '@/ui';

const monthLabel = (ms: number) =>
  new Date(ms).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

export function PracticeScreen() {
  const router = useRouter();
  const [section, setSection] = useState<SectionId | 'ALL'>('ALL');
  const [topic, setTopic] = useState<TopicId | 'ALL'>('ALL');
  const [count, setCount] = useState<number>(learningConfig.practiceSessionSizes[0]);

  const data = useQuery(
    () => ({
      topicCounts: contentRepo.topicCounts(),
      wrong: attemptRepo.wrongQuestionIds().length,
      bookmarked: metaRepo.bookmarkedIds().length,
      caSets: contentRepo.listSets({ kinds: ['current_affairs'] }),
      topicSets: contentRepo.listSets({ kinds: ['topic_set', 'reasoning'] }),
    }),
    [],
  );

  const { topicCounts, caSets } = data;
  const topics = useMemo(
    () => topicCounts.filter((c) => section === 'ALL' || c.section === section),
    [topicCounts, section],
  );
  const caByMonth = useMemo(() => {
    const groups = new Map<string, typeof caSets>();
    for (const s of caSets) {
      const key = monthLabel(s.releaseAt);
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    return [...groups];
  }, [caSets]);

  const start = (source: PracticeSource = 'NEW') => {
    const id = sessionService.startPractice({
      source,
      count: source === 'NEW' ? count : 30,
      section: section === 'ALL' ? undefined : section,
      topic: topic === 'ALL' ? undefined : topic,
      title:
        source === 'WRONG'
          ? t('practice.wrong')
          : source === 'BOOKMARKED'
            ? t('practice.bookmarked')
            : topic !== 'ALL'
              ? TOPIC_LABELS[topic]
              : section !== 'ALL'
                ? SECTION_LABELS[section].title
                : t('tab.practice'),
    });
    if (id) router.push(`/test/${id}`);
    else Alert.alert(t('practice.nothing'));
  };

  return (
    <Screen title={t('tab.practice')} subtitle={t('practice.subtitle')}>
      <Card>
        <Text variant="label" tone="muted">
          {t('practice.section')}
        </Text>
        <ChipGroup
          scroll
          options={[
            { value: 'ALL' as const, label: t('practice.all') },
            ...SECTIONS.map((s) => ({ value: s, label: SECTION_LABELS[s].title })),
          ]}
          value={section}
          onChange={(v) => {
            setSection(v);
            setTopic('ALL');
          }}
        />
        <Text variant="label" tone="muted">
          {t('practice.topic')}
        </Text>
        <ChipGroup
          options={[
            { value: 'ALL' as const, label: t('practice.all') },
            ...topics.map((c) => ({ value: c.topic, label: `${TOPIC_LABELS[c.topic]} (${c.count})` })),
          ]}
          value={topic}
          onChange={setTopic}
        />
        <Text variant="label" tone="muted">
          {t('practice.count')}
        </Text>
        <ChipGroup
          options={learningConfig.practiceSessionSizes.map((n) => ({ value: n, label: String(n) }))}
          value={count}
          onChange={setCount}
        />
        <Button label={t('practice.start')} icon="play" onPress={() => start('NEW')} />
      </Card>

      <Card>
        <ListRow
          icon="close-circle-outline"
          title={t('practice.wrong')}
          subtitle={String(data.wrong)}
          onPress={data.wrong ? () => start('WRONG') : undefined}
        />
        <ListRow
          icon="star-outline"
          title={t('practice.bookmarked')}
          subtitle={String(data.bookmarked)}
          onPress={data.bookmarked ? () => start('BOOKMARKED') : undefined}
        />
        <ListRow icon="cards-outline" title={t('revision.title')} onPress={() => router.push('/revision')} />
      </Card>

      {data.topicSets.length ? (
        <>
          <SectionTitle title={t('practice.topicSets')} />
          <Card>
            {data.topicSets.map((s) => (
              <ListRow
                key={s.id}
                title={s.title}
                subtitle={t('common.questions', { n: s.questionCount })}
                onPress={() => router.push(`/instructions/${s.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}

      {caByMonth.length ? (
        <>
          <SectionTitle title={t('practice.currentAffairs')} />
          {caByMonth.map(([month, sets]) => (
            <Card key={month}>
              <Text variant="label" tone="muted">
                {month}
              </Text>
              {sets.map((s) => (
                <ListRow
                  key={s.id}
                  title={s.title}
                  subtitle={t('common.questions', { n: s.questionCount })}
                  onPress={() => router.push(`/instructions/${s.id}`)}
                />
              ))}
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
