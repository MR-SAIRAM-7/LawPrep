import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { masteryRules } from '@/config/learning';
import { useQuery } from '@/db/useQuery';
import { localized, primaryLanguage } from '@/domain/content/schema';
import { isTopic, sectionOfTopic, topicLabel, type TopicId } from '@/domain/content/taxonomy';
import { nextTierGap, type TierGap } from '@/domain/mastery/tiers';
import { t } from '@/i18n';
import { cardProgressRepo } from '@/repositories/cardProgressRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { analyticsService } from '@/services/analyticsService';
import { sessionService } from '@/services/sessionService';
import { useSettings } from '@/stores/settings';
import {
  Button,
  Card,
  EmptyState,
  ListRow,
  pct,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  spacing,
  Text,
} from '@/ui';

import { TIER_LABEL } from '../shared/display';
import { inReadingOrder, statusOf } from './reading';

/**
 * What the next tier still needs, as short lines ("Answer 6 more new questions"). Before the
 * first answer only the count is worth saying: accuracy and days follow from answering.
 */
function gapLines(gap: TierGap, answered: number): string[] {
  const lines: string[] = [];
  if (gap.fresh)
    lines.push(
      answered ? t('topic.needFresh', { n: gap.fresh }) : t('topic.needFreshStart', { n: gap.fresh }),
    );
  if (!answered) return lines;
  if (gap.accuracy != null) lines.push(t('topic.needAccuracy', { acc: pct(gap.accuracy) }));
  if (gap.sessions)
    lines.push(gap.sessions === 1 ? t('topic.needSession') : t('topic.needSessions', { n: gap.sessions }));
  if (gap.retention) lines.push(t('topic.needRetention', { n: gap.retention }));
  return lines;
}

const emptyEvidence = {
  freshAttempted: 0,
  freshCorrect: 0,
  freshAccuracy: 0,
  sessions: 0,
  retentionPasses: 0,
  repeatAttempted: 0,
  repeatCorrect: 0,
};

const tierMinFresh = (tier: TierGap['tier']) =>
  tier === 'BRONZE'
    ? masteryRules.bronze.minFresh
    : tier === 'SILVER'
      ? masteryRules.silver.minFresh
      : masteryRules.gold.minFresh;

export function TopicScreen() {
  const { topic: raw } = useLocalSearchParams<{ topic: string }>();
  const router = useRouter();
  const lang = primaryLanguage(useSettings((s) => s.contentLanguage));
  const topic = (isTopic(raw) ? raw : 'CONSTITUTION') as TopicId;

  const data = useQuery(() => {
    const progress = cardProgressRepo.all();
    const stats = analyticsService.topicProgress(topic);
    return {
      cards: inReadingOrder(contentRepo.listCards({ topic })).map((c) => ({
        card: c,
        status: statusOf(progress, c.id),
      })),
      materials: contentRepo.listMaterials({ topic }),
      stats,
      gap: stats ? nextTierGap(stats.evidence, masteryRules) : nextTierGap(emptyEvidence, masteryRules),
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
      title: pyqOnly ? `${topicLabel(topic)} · PYQ` : topicLabel(topic),
    });
    if (id) router.push(`/test/${id}`);
    else Alert.alert(t('topic.noQuestions'));
  };

  const read = data.cards.filter((c) => c.status !== 'NEW').length;
  const nextCard = data.cards.find((c) => c.status === 'NEW')?.card;
  const tier = data.stats?.tier ?? 'NONE';
  const gap = data.gap;
  const lines = gap ? gapLines(gap, data.stats?.evidence.freshAttempted ?? 0) : [];
  // Learn first, then practise: an unread card leads, practice follows.
  const readFirst = Boolean(nextCard);

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: topicLabel(topic) }} />

      {/* Mastery: where the topic stands and what the next tier still needs. */}
      <Card style={styles.mastery}>
        <Row align="flex-start">
          <View style={styles.flex}>
            <Text variant="caption" tone="muted">
              {t('topic.mastery')}
            </Text>
            <Text variant="title">{tier === 'NONE' ? t('topic.tierNone') : TIER_LABEL[tier]}</Text>
          </View>
          {data.stats ? (
            <View style={styles.accuracy}>
              <Text variant="title" tabular>
                {pct(data.stats.accuracy)}
              </Text>
              <Text variant="caption" tone="muted" tabular>
                {t('topic.over', { n: data.stats.evidence.freshAttempted })}
              </Text>
            </View>
          ) : null}
        </Row>
        {gap ? (
          <View style={styles.gap}>
            <ProgressBar
              value={
                data.stats ? Math.min(data.stats.evidence.freshAttempted / tierMinFresh(gap.tier), 1) : 0
              }
              accessibilityLabel={t('topic.toTier', { tier: TIER_LABEL[gap.tier] })}
            />
            <Text variant="label" tone="secondary">
              {t('topic.toTier', { tier: TIER_LABEL[gap.tier] })}
            </Text>
            {lines.map((l) => (
              <Text key={l} tone="secondary">
                {l}
              </Text>
            ))}
          </View>
        ) : (
          <Text tone="secondary">{t('topic.gold')}</Text>
        )}
      </Card>

      <View style={styles.actions}>
        {readFirst ? (
          <Button
            label={read ? t('topic.readNext') : t('topic.readFirst')}
            icon="book-open-page-variant-outline"
            onPress={() => router.push(`/card/${nextCard!.id}`)}
          />
        ) : null}
        <Button
          variant={readFirst ? 'secondary' : 'primary'}
          label={t('topic.practise', { n: Math.min(10, data.questionCount) || 10 })}
          icon="pencil-outline"
          disabled={data.questionCount === 0}
          onPress={() => practise()}
        />
        {data.pyqCount ? (
          <Button
            variant={readFirst ? 'ghost' : 'secondary'}
            label={t('topic.practisePyq', { n: data.pyqCount })}
            icon="history"
            onPress={() => practise(true)}
          />
        ) : null}
      </View>

      <SectionTitle
        title={t('topic.cards')}
        action={
          data.cards.length ? (
            <Text variant="label" tone="muted" tabular>
              {t('topic.read', { read, total: data.cards.length })}
            </Text>
          ) : undefined
        }
      />
      {data.cards.length === 0 ? (
        <EmptyState icon="book-outline" title={t('learn.noCards')} />
      ) : (
        <Card list>
          {data.cards.map(({ card, status }) => (
            <ListRow
              key={card.id}
              icon={
                status === 'CHECKED'
                  ? 'check-circle-outline'
                  : status === 'READ'
                    ? 'eye-check-outline'
                    : 'circle-outline'
              }
              iconColor={status === 'CHECKED' ? 'success' : 'textMuted'}
              title={localized(card.title, lang)}
              subtitle={
                status === 'CHECKED'
                  ? t('topic.cardChecked')
                  : status === 'READ'
                    ? t('topic.cardRead')
                    : card.isSample
                      ? t('common.sample')
                      : undefined
              }
              onPress={() => router.push(`/card/${card.id}`)}
            />
          ))}
        </Card>
      )}

      {data.materials.length ? (
        <>
          <SectionTitle title={t('topic.notes')} />
          <Card list>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mastery: { padding: 20, gap: spacing.lg },
  accuracy: { alignItems: 'flex-end' },
  gap: { gap: spacing.sm },
  actions: { gap: spacing.sm },
});
