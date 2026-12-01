import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { notifyDataChanged } from '@/db/events';
import { useQuery } from '@/db/useQuery';
import { localized } from '@/domain/content/schema';
import { topicLabel } from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import type { AchievementDef } from '@/domain/gamification/achievements';
import { cardProgressRepo, type Familiarity } from '@/repositories/cardProgressRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { gamificationService } from '@/services/gamificationService';
import { sessionService } from '@/services/sessionService';
import { useSettings } from '@/stores/settings';
import {
  answerFeedback,
  Bilingual,
  Button,
  Card,
  ChipGroup,
  Icon,
  Meta,
  Row,
  Screen,
  SectionTitle,
  spacing,
  Text,
  useTheme,
} from '@/ui';

import { useContentLanguage, useOptionLabel } from '../shared/display';
import { UnlockBanner } from '../shared/gamification';
import { MatchTable, OptionButton, PassageBlock } from '../test/components';
import { NotFound } from '../shared/NotFound';

export function CardScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const { mode, primary } = useContentLanguage();
  const label = useOptionLabel();
  const game = useSettings().gamificationEnabled;
  const { colors } = useTheme();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  // Achievements unlocked by opening this card, and by passing its quick check.
  const [readUnlocks, setReadUnlocks] = useState<AchievementDef[]>([]);
  const [checkUnlocks, setCheckUnlocks] = useState<AchievementDef[]>([]);

  const data = useQuery(() => {
    const card = contentRepo.getCard(cardId);
    if (!card) return null;
    // Next card in the same topic: the next unread one, else simply the next one.
    const siblings = contentRepo.listCards({ topic: card.topic });
    const at = siblings.findIndex((c) => c.id === cardId);
    const after = [...siblings.slice(at + 1), ...siblings.slice(0, Math.max(at, 0))];
    const inTopic =
      after.find((c) => cardProgressRepo.get(c.id).status === 'NEW') ?? siblings[at + 1] ?? undefined;
    // Topic finished: keep the reading streak going with the first unread card elsewhere.
    const elsewhere = inTopic
      ? undefined
      : contentRepo.listCards().find((c) => c.id !== cardId && cardProgressRepo.get(c.id).status === 'NEW');
    const nextCard = inTopic ?? elsewhere;
    return {
      card,
      progress: cardProgressRepo.get(cardId),
      checks: contentRepo.questionsByIds(card.quickCheckIds),
      nextCard,
      nextIsNewTopic: !inTopic && Boolean(elsewhere),
    };
  }, [cardId]);

  useEffect(() => {
    if (!data?.card) return;
    // Mark as read once, when the card opens (each card is its own screen, so state starts fresh).
    const unlocked = gamificationService.unlockedBy(() => cardProgressRepo.advance(cardId, 'READ'));
    notifyDataChanged();
    if (unlocked.length) setTimeout(() => setReadUnlocks(unlocked), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  if (!data) return <NotFound />;
  const { card, progress, checks, nextCard, nextIsNewTopic } = data;

  const answer = (questionId: string, key: string, correctKey: string) => {
    if (answers[questionId]) return;
    const next = { ...answers, [questionId]: key };
    setAnswers(next);
    answerFeedback(key === correctKey);
    const allRight = checks.every((q) => next[q.id] === q.correctKey);
    if (key === correctKey && allRight) {
      setCheckUnlocks(gamificationService.unlockedBy(() => cardProgressRepo.advance(cardId, 'CHECKED')));
      notifyDataChanged();
    }
  };

  const seeAchievements = () => router.push('/achievements');

  const practise = (ids?: string[]) => {
    const id = ids?.length
      ? sessionService.startQuestions(ids, localized(card.title, primary))
      : sessionService.startPractice({
          section: card.section,
          topic: card.topic,
          count: 10,
          title: topicLabel(card.topic),
        });
    if (id) router.push(`/test/${id}`);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: topicLabel(card.topic) }} />
      <View style={styles.titleBlock}>
        <Bilingual text={card.title} mode={mode} variant="title" />
        <Meta
          items={[
            card.subtopic,
            card.isSample && t('common.sample'),
            card.isAi && t('common.ai'),
            card.lawVersionDate && `Law as of ${card.lawVersionDate}`,
          ]}
        />
      </View>

      {game ? readUnlocks.map((a) => <UnlockBanner key={a.id} a={a} onPress={seeAchievements} />) : null}

      <Bilingual text={card.explanation} mode={mode} />

      {card.example ? (
        <Card>
          <Text variant="label" tone="muted">
            {t('card.example')}
          </Text>
          <Bilingual text={card.example} mode={mode} />
        </Card>
      ) : null}

      {card.keyReferences.length ? (
        <Card>
          <Text variant="label" tone="muted">
            {t('card.keyRefs')}
          </Text>
          {card.keyReferences.map((r) => (
            <View key={r.label}>
              <Text variant="bodyStrong">{r.label}</Text>
              {r.detail ? <Text tone="secondary">{r.detail}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}

      {/* The one passage to keep: an inked margin note in the reading serif. */}
      <View style={[styles.remember, { borderColor: colors.accent }]}>
        <Text variant="label" tone="accent">
          {t('card.remember')}
        </Text>
        <Bilingual text={card.remember} mode={mode} variant="quote" />
      </View>

      {card.trap ? (
        <Card tone="danger">
          <Row>
            <Icon name="alert-outline" color="danger" />
            <Text variant="label" tone="danger">
              {t('card.trap')}
            </Text>
          </Row>
          <Bilingual text={card.trap} mode={mode} />
        </Card>
      ) : null}

      {checks.length ? (
        <>
          <SectionTitle title={t('card.quickCheck')} />
          {checks.map((q) => {
            const chosen = answers[q.id];
            return (
              <Card key={q.id}>
                {q.passage ? <PassageBlock passage={q.passage} mode={mode} /> : null}
                <Bilingual text={q.question} mode={mode} variant="bodyStrong" />
                {q.match ? <MatchTable match={q.match} mode={mode} /> : null}
                {q.options.map((o) => (
                  <OptionButton
                    key={o.key}
                    option={o}
                    label={label(o.key)}
                    mode={mode}
                    disabled={Boolean(chosen)}
                    state={
                      !chosen
                        ? 'idle'
                        : o.key === q.correctKey
                          ? 'correct'
                          : o.key === chosen
                            ? 'wrong'
                            : 'dimmed'
                    }
                    onPress={() => answer(q.id, o.key, q.correctKey)}
                  />
                ))}
                {chosen ? <Bilingual text={q.explanation} mode={mode} tone="secondary" /> : null}
              </Card>
            );
          })}
        </>
      ) : null}

      {game ? checkUnlocks.map((a) => <UnlockBanner key={a.id} a={a} onPress={seeAchievements} />) : null}

      <Card>
        <Text variant="label" tone="muted">
          {t('card.familiarity')}
        </Text>
        <ChipGroup
          options={[
            { value: 'STUDIED' as Familiarity, label: t('card.studied') },
            { value: 'NEEDS_REVISION' as Familiarity, label: t('card.needsRevision') },
            { value: 'NEW' as Familiarity, label: t('card.new') },
          ]}
          value={progress.familiarity}
          onChange={(f) => {
            cardProgressRepo.setFamiliarity(cardId, f);
            notifyDataChanged();
          }}
        />
      </Card>

      <View style={styles.actions}>
        {nextCard && nextIsNewTopic ? (
          <Text tone="muted" variant="caption">
            {t('card.topicDone', { topic: topicLabel(card.topic) })}
          </Text>
        ) : null}
        {nextCard ? (
          <Button
            label={
              nextIsNewTopic
                ? `${t('card.nextTopic')} · ${topicLabel(nextCard.topic)}`
                : `${t('card.next')} · ${localized(nextCard.title, primary)}`
            }
            icon="arrow-right"
            iconEnd
            onPress={() => router.replace(`/card/${nextCard.id}`)}
          />
        ) : (
          <Text tone="muted" variant="caption">
            {t('card.allRead')}
          </Text>
        )}
        <Button
          label={t('card.practiseTopic')}
          icon="pencil-outline"
          variant={nextCard ? 'secondary' : 'primary'}
          onPress={() => practise(card.questionIds)}
        />
      </View>

      <View style={styles.sources}>
        <Text variant="label" tone="muted">
          {t('card.sources')}
        </Text>
        {card.sources.map((s) => (
          <Text key={s} variant="caption" tone="muted">
            {s}
          </Text>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: spacing.sm },
  remember: { borderLeftWidth: 2, paddingLeft: spacing.lg, paddingVertical: spacing.xs, gap: spacing.sm },
  actions: { gap: spacing.sm },
  sources: { gap: spacing.xs },
});
