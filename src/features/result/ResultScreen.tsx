import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { learningConfig } from '@/config/learning';
import { useQuery } from '@/db/useQuery';
import { SECTION_LABELS, topicLabel, type SectionId, type TopicId } from '@/domain/content/taxonomy';
import { pacingCheckpoints } from '@/domain/exam/pacing';
import { isCorrect, scoreAttempt } from '@/domain/exam/scoring';
import { formatDuration } from '@/domain/exam/timer';
import { t } from '@/i18n';
import { attemptRepo } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { gamificationService } from '@/services/gamificationService';
import { sessionService } from '@/services/sessionService';
import { useSettings } from '@/stores/settings';
import {
  accuracyColor,
  BarRow,
  Button,
  Card,
  pct,
  Row,
  Screen,
  SectionTitle,
  SquareRow,
  spacing,
  Stat,
  Text,
  type SquareState,
} from '@/ui';

import { RewardsCard } from '../shared/gamification';

export function ResultScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const router = useRouter();
  const game = useSettings((s) => s.gamificationEnabled);

  const data = useQuery(() => {
    const attempt = attemptRepo.get(attemptId);
    if (!attempt) return null;
    const questions = contentRepo.questionsByIds(attempt.questionIds);
    const responses = attemptRepo.responses(attemptId);
    return { attempt, questions, responses, reward: gamificationService.rewardFor(attemptId) };
  }, [attemptId]);

  const view = useMemo(() => {
    if (!data) return null;
    const { attempt, questions, responses } = data;
    const report = scoreAttempt(questions, responses);
    const pacing =
      attempt.durationMs && attempt.mode !== 'PRACTICE'
        ? pacingCheckpoints({
            startedAt: attempt.startedAt,
            durationMs: attempt.durationMs,
            totalQuestions: questions.length,
            firstAnsweredAt: responses.map((r) => r.answeredAt).filter((x): x is number => x != null),
            checkpointsMin: learningConfig.mockPacingCheckpointsMin,
          })
        : [];
    const keyById = new Map(questions.map((q) => [q.id, q.correctKey]));
    const byQuestion = new Map(responses.map((r) => [r.questionId, r]));
    // The answer sheet in question order: right, wrong, or left blank.
    const sheet: SquareState[] = questions.map((q) => {
      const r = byQuestion.get(q.id);
      if (r?.selectedKey == null) return 'empty';
      return isCorrect(r.selectedKey, q.correctKey) ? 'right' : 'wrong';
    });
    const wrongIds = responses
      .filter((r) => r.visited && !isCorrect(r.selectedKey, keyById.get(r.questionId) ?? ''))
      .map((r) => r.questionId);
    const weakTopics = Object.entries(report.byTopic)
      .filter(([, tally]) => tally.total >= 2)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)
      .slice(0, 5);
    return { report, pacing, wrongIds, weakTopics, sheet };
  }, [data]);

  if (!data || !view) return null;
  const { attempt } = data;
  const { report, pacing, wrongIds, weakTopics, sheet } = view;
  const o = report.overall;
  const timeMs = attempt.finishedAt ? attempt.finishedAt - attempt.startedAt : 0;

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('result.title') }} />

      {/* The score is this screen's one big figure. */}
      <Card style={styles.score}>
        <Text variant="caption" tone="muted">
          {attempt.title}
        </Text>
        <View>
          <Text variant="figure" accessibilityLabel={`${o.correct} out of ${o.total}`}>
            {o.correct}
            <Text variant="title" tone="muted">
              {' '}
              / {o.total}
            </Text>
          </Text>
          <Text tone="secondary" tabular>
            {pct(o.total ? o.correct / o.total : 0)}
          </Text>
        </View>
        {sheet.length <= 30 ? (
          <SquareRow
            states={sheet}
            accessibilityLabel={t('result.sheet', { right: o.correct, wrong: o.wrong, blank: o.unanswered })}
          />
        ) : null}
        {attempt.setId ? (
          <Text variant="caption" tone={attempt.isFirstAttempt ? 'accent' : 'muted'}>
            {attempt.isFirstAttempt ? t('result.firstAttempt') : t('result.repeat')}
          </Text>
        ) : null}
      </Card>

      {/* What to do with the result comes right after it. */}
      <View style={styles.actions}>
        <Button
          label={t('result.review')}
          icon="clipboard-text-search-outline"
          onPress={() => router.push(`/review/${attemptId}`)}
        />
        {wrongIds.length ? (
          <Button
            label={t('result.retryWrong', { n: wrongIds.length })}
            variant="secondary"
            icon="refresh"
            onPress={() => {
              const id = sessionService.startQuestions(wrongIds, t('result.retryTitle'));
              if (id) router.replace(`/test/${id}`);
            }}
          />
        ) : null}
      </View>

      {game && data.reward ? (
        <RewardsCard reward={data.reward} onAchievements={() => router.push('/achievements')} />
      ) : null}

      <Card>
        <Row>
          <Stat label={t('result.correct')} value={String(o.correct)} />
          <Stat label={t('result.wrong')} value={String(o.wrong)} />
          <Stat label={t('result.unanswered')} value={String(o.unanswered)} />
          <Stat label={t('result.time')} value={formatDuration(timeMs)} />
        </Row>
      </Card>

      {Object.keys(report.bySection).length > 1 ? (
        <>
          <SectionTitle title={t('result.sections')} />
          <Card>
            {Object.entries(report.bySection).map(([section, tally]) => (
              <BarRow
                key={section}
                label={`${SECTION_LABELS[section as SectionId].part} · ${SECTION_LABELS[section as SectionId].title}`}
                value={tally.total ? tally.correct / tally.total : 0}
                detail={`${tally.correct}/${tally.total}`}
                color={accuracyColor(tally.accuracy)}
              />
            ))}
          </Card>
        </>
      ) : null}

      {pacing.length ? (
        <>
          <SectionTitle title={t('result.pacing')} />
          <Card>
            {pacing.map((p) => (
              <Text key={p.minute} tone={p.delta < 0 ? 'danger' : 'default'} tabular>
                {t('result.pacingLine', { m: p.minute, answered: p.answered, target: p.target })}
              </Text>
            ))}
          </Card>
        </>
      ) : null}

      {weakTopics.length ? (
        <>
          <SectionTitle title={t('result.topics')} />
          <Text variant="caption" tone="secondary">
            {t('result.topicsHint')}
          </Text>
          <Card>
            {weakTopics.map(([topic, tally]) => (
              <BarRow
                key={topic}
                label={topicLabel(topic as TopicId)}
                value={tally.correct / tally.total}
                detail={`${tally.correct}/${tally.total}`}
                color={accuracyColor(tally.correct / tally.total)}
                onPress={() => router.push(`/topic/${topic}`)}
              />
            ))}
          </Card>
        </>
      ) : null}

      <Button label={t('result.home')} variant="ghost" onPress={() => router.dismissTo('/')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  score: { padding: 20, gap: spacing.md },
  actions: { gap: spacing.sm },
});
