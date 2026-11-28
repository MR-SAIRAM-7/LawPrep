import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { notifyDataChanged } from '@/db/events';
import { useQuery } from '@/db/useQuery';
import { localized } from '@/domain/content/schema';
import { TOPIC_LABELS } from '@/domain/content/taxonomy';
import { t } from '@/i18n';
import { cardProgressRepo, type Familiarity } from '@/repositories/cardProgressRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { sessionService } from '@/services/sessionService';
import { useSettings } from '@/stores/settings';
import { Button, Card, ChipGroup, Pill, Row, Screen, SectionTitle, Text } from '@/ui';

import { OptionButton } from '../test/components';

export function CardScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const lang = useSettings((s) => s.contentLanguage);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const data = useQuery(() => {
    const card = contentRepo.getCard(cardId);
    if (!card) return null;
    return {
      card,
      progress: cardProgressRepo.get(cardId),
      checks: contentRepo.questionsByIds(card.quickCheckIds),
    };
  }, [cardId]);

  useEffect(() => {
    if (data?.card) {
      cardProgressRepo.advance(cardId, 'READ');
      notifyDataChanged();
    }
    // Mark as read once, when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  if (!data) return null;
  const { card, progress, checks } = data;
  const L = (text: Parameters<typeof localized>[0]) => localized(text, lang);

  const answer = (questionId: string, key: string, correctKey: string) => {
    if (answers[questionId]) return;
    const next = { ...answers, [questionId]: key };
    setAnswers(next);
    const allRight = checks.every((q) => next[q.id] === q.correctKey);
    if (key === correctKey && allRight) {
      cardProgressRepo.advance(cardId, 'CHECKED');
      notifyDataChanged();
    }
  };

  const practise = (ids?: string[]) => {
    const id = ids?.length
      ? sessionService.startQuestions(ids, L(card.title))
      : sessionService.startPractice({
          section: card.section,
          topic: card.topic,
          count: 10,
          title: TOPIC_LABELS[card.topic],
        });
    if (id) router.push(`/test/${id}`);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: TOPIC_LABELS[card.topic] }} />
      <View style={{ gap: 6 }}>
        <Text variant="title" lang={lang}>
          {L(card.title)}
        </Text>
        <Row wrap>
          {card.subtopic ? <Pill label={card.subtopic} /> : null}
          {card.isSample ? <Pill label={t('common.sample')} tone="accent" /> : null}
          {card.lawVersionDate ? <Pill label={`Law as of ${card.lawVersionDate}`} /> : null}
        </Row>
      </View>

      <Text lang={lang}>{L(card.explanation)}</Text>

      {card.example ? (
        <Card>
          <Text variant="label" tone="muted">
            {t('card.example')}
          </Text>
          <Text lang={lang}>{L(card.example)}</Text>
        </Card>
      ) : null}

      {card.keyReferences.length ? (
        <Card>
          <Text variant="label" tone="muted">
            {t('card.keyRefs')}
          </Text>
          {card.keyReferences.map((r) => (
            <Text key={r.label}>
              <Text variant="bodyStrong">{r.label}</Text>
              {r.detail ? ` — ${r.detail}` : ''}
            </Text>
          ))}
        </Card>
      ) : null}

      <Card tone="primary">
        <Text variant="label" tone="primary">
          {t('card.remember')}
        </Text>
        <Text variant="bodyStrong" lang={lang}>
          {L(card.remember)}
        </Text>
      </Card>

      {card.trap ? (
        <Card tone="danger">
          <Text variant="label" tone="danger">
            {t('card.trap')}
          </Text>
          <Text lang={lang}>{L(card.trap)}</Text>
        </Card>
      ) : null}

      {checks.length ? (
        <>
          <SectionTitle title={t('card.quickCheck')} />
          {checks.map((q) => {
            const chosen = answers[q.id];
            return (
              <Card key={q.id}>
                <Text variant="bodyStrong" lang={lang}>
                  {L(q.question)}
                </Text>
                {q.options.map((o) => (
                  <OptionButton
                    key={o.key}
                    option={o}
                    lang={lang}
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
                {chosen && q.explanation ? <Text lang={lang}>{L(q.explanation)}</Text> : null}
              </Card>
            );
          })}
        </>
      ) : null}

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

      <View style={{ gap: 8 }}>
        <Button
          label={t('card.practiseTopic')}
          icon="pencil-outline"
          onPress={() => practise(card.questionIds)}
        />
      </View>

      <View style={{ gap: 4 }}>
        <Text variant="label" tone="muted">
          {t('card.sources')}
        </Text>
        {card.sources.map((s) => (
          <Text key={s} variant="caption" tone="muted">
            • {s}
          </Text>
        ))}
      </View>
    </Screen>
  );
}
