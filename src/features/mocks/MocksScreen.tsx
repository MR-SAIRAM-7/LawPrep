import { useRouter } from 'expo-router';

import { useQuery } from '@/db/useQuery';
import { t } from '@/i18n';
import { analyticsRepo } from '@/repositories/analyticsRepo';
import { attemptRepo } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { Card, EmptyState, Pill, Row, Screen, Text } from '@/ui';

export function MocksScreen() {
  const router = useRouter();
  const data = useQuery(() => {
    const sets = contentRepo.listSets({ kinds: ['pyq_paper', 'mock'] });
    const attempts = attemptRepo.listSubmitted({ modes: ['MOCK'] });
    const scores = new Map(analyticsRepo.mockResults().map((r) => [r.attemptId, r]));
    const inProgress = attemptRepo.inProgress();
    return sets.map((set) => {
      const first = attempts.find((a) => a.setId === set.id && a.isFirstAttempt);
      const firstScore = first ? scores.get(first.id) : undefined;
      return { set, firstScore, resumeId: inProgress?.setId === set.id ? inProgress.id : null };
    });
  }, []);

  return (
    <Screen title={t('tab.mocks')} subtitle={t('mocks.subtitle')}>
      {data.length === 0 ? <EmptyState icon="file-document-outline" title={t('mocks.empty')} /> : null}
      {data.map(({ set, firstScore, resumeId }) => (
        <Card
          key={set.id}
          onPress={() => router.push(resumeId ? `/test/${resumeId}` : `/instructions/${set.id}`)}
          accessibilityLabel={set.title}>
          <Row>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {set.title}
            </Text>
            {set.isSample ? <Pill label={t('common.sample')} tone="accent" /> : null}
          </Row>
          <Text variant="caption" tone="muted">
            {t('common.questions', { n: set.questionCount })}
            {set.durationMin ? ` · ${t('common.minutes', { n: set.durationMin })}` : ''}
          </Text>
          {resumeId ? (
            <Pill label={t('common.resume')} tone="accent" />
          ) : firstScore ? (
            <Pill
              label={t('mocks.best', { score: firstScore.score, total: firstScore.total })}
              tone="success"
            />
          ) : (
            <Pill label={t('mocks.notStarted')} />
          )}
        </Card>
      ))}
    </Screen>
  );
}
