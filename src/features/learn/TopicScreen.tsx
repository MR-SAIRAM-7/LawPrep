import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Alert } from 'react-native';

import { useQuery } from '@/db/useQuery';
import { localized, primaryLanguage } from '@/domain/content/schema';
import { isTopic, sectionOfTopic, TOPIC_LABELS, type TopicId } from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { cardProgressRepo } from '@/repositories/cardProgressRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { analyticsService } from '@/services/analyticsService';
import { sessionService } from '@/services/sessionService';
import { useSettings } from '@/stores/settings';
import { Button, Card, EmptyState, ListRow, pct, Pill, Row, Screen, SectionTitle, Text } from '@/ui';

const TIER_TONE = { NONE: 'default', BRONZE: 'accent', SILVER: 'default', GOLD: 'success' } as const;

export function TopicScreen() {
  const { topic: raw } = useLocalSearchParams<{ topic: string }>();
  const router = useRouter();
  const lang = primaryLanguage(useSettings((s) => s.contentLanguage));
  const topic = (isTopic(raw) ? raw : 'CONSTITUTION') as TopicId;

  const data = useQuery(() => {
    const progress = cardProgressRepo.all();
    return {
      cards: contentRepo
        .listCards({ topic })
        .map((c) => ({ card: c, status: progress.get(c.id)?.status ?? 'NEW' })),
      materials: contentRepo.listMaterials({ topic }),
      stats: analyticsService.topicProgress(topic),
      questionCount: contentRepo.questionPool({ topic }).length,
      pyqCount: contentRepo.questionPool({ topic, pyqOnly: true }).length,
    };
  }, [topic]);

  const practise = (pyqOnly = false) => {
    const id = sessionService.startPractice({
      section: sectionOfTopic(topic),
      topic,
      count: 10,
      source: pyqOnly ? 'PYQ' : 'NEW',
      title: pyqOnly ? `${TOPIC_LABELS[topic]} · PYQ` : TOPIC_LABELS[topic],
    });
    if (id) router.push(`/test/${id}`);
    else Alert.alert(t('topic.noQuestions'));
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: TOPIC_LABELS[topic] }} />

      {data.stats ? (
        <Card tone="primary">
          <Row>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {t('topic.stats', { acc: pct(data.stats.accuracy), n: data.stats.evidence.freshAttempted })}
            </Text>
            {data.stats.tier !== 'NONE' ? (
              <Pill label={data.stats.tier} tone={TIER_TONE[data.stats.tier]} />
            ) : null}
          </Row>
        </Card>
      ) : null}

      <Button
        label={`${t('topic.practise')} (${data.questionCount})`}
        icon="pencil-outline"
        disabled={data.questionCount === 0}
        onPress={() => practise()}
      />
      {data.pyqCount ? (
        <Button
          variant="secondary"
          label={t('topic.practisePyq', { n: data.pyqCount })}
          icon="history"
          onPress={() => practise(true)}
        />
      ) : null}

      {data.materials.length ? (
        <>
          <SectionTitle title={t('topic.notes')} />
          <Card>
            {data.materials.map((m) => (
              <ListRow
                key={m.id}
                icon="text-box-outline"
                title={localized(m.title, lang)}
                subtitle={[
                  m.readMinutes ? t('material.minutes', { n: m.readMinutes }) : null,
                  m.isAi ? t('common.ai') : null,
                  m.isSample ? t('common.sample') : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => router.push(`/material/${m.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle title={t('topic.cards')} />
      {data.cards.length === 0 ? (
        <EmptyState icon="book-outline" title={t('learn.noCards')} />
      ) : (
        <Card>
          {data.cards.map(({ card, status }) => (
            <ListRow
              key={card.id}
              icon={
                status === 'CHECKED'
                  ? 'check-circle'
                  : status === 'READ'
                    ? 'eye-check-outline'
                    : 'circle-outline'
              }
              title={localized(card.title, lang)}
              subtitle={card.isSample ? t('common.sample') : card.isAi ? t('common.ai') : undefined}
              onPress={() => router.push(`/card/${card.id}`)}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}
