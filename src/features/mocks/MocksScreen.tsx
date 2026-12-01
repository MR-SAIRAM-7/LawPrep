import { useRouter } from 'expo-router';

import type { QuestionSetView } from '@/db/mappers';
import { useQuery } from '@/db/useQuery';
import { t } from '@/i18n';
import { analyticsRepo } from '@/repositories/analyticsRepo';
import { attemptRepo } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { Card, EmptyState, Meta, Row, Screen, SectionTitle, Text } from '@/ui';

import { examPatternText, useExamProfile } from '../shared/display';

interface PaperRow {
  set: QuestionSetView;
  firstScore: { score: number; total: number } | undefined;
  resumeId: string | null;
}

/**
 * Previous-year TG LAWCET papers come first (newest year first): they are the most honest
 * measure of readiness. Model papers in the TG pattern follow.
 */
export function MocksScreen() {
  const router = useRouter();
  const profile = useExamProfile();
  const data = useQuery(() => {
    const sets = contentRepo.listSets({ kinds: ['pyq_paper', 'mock'] });
    const attempts = attemptRepo.listSubmitted({ modes: ['MOCK'] });
    const scores = new Map(analyticsRepo.mockResults().map((r) => [r.attemptId, r]));
    const inProgress = attemptRepo.inProgress();
    const rows: PaperRow[] = sets.map((set) => {
      const first = attempts.find((a) => a.setId === set.id && a.isFirstAttempt);
      const firstScore = first ? scores.get(first.id) : undefined;
      return { set, firstScore, resumeId: inProgress?.setId === set.id ? inProgress.id : null };
    });
    const pyq = rows
      .filter((r) => r.set.kind === 'pyq_paper')
      .sort((a, b) => (b.set.year ?? 0) - (a.set.year ?? 0) || a.set.title.localeCompare(b.set.title));
    return { pyq, model: rows.filter((r) => r.set.kind === 'mock') };
  }, []);

  const paper = ({ set, firstScore, resumeId }: PaperRow) => (
    <Card
      key={set.id}
      onPress={() => router.push(resumeId ? `/test/${resumeId}` : `/instructions/${set.id}`)}
      accessibilityLabel={set.title}>
      <Row align="flex-start">
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {set.title}
        </Text>
        {set.year ? (
          <Text variant="label" tone="muted" tabular>
            {set.year}
          </Text>
        ) : null}
      </Row>
      <Meta
        items={[
          t('common.questions', { n: set.questionCount }),
          set.durationMin && t('common.minutes', { n: set.durationMin }),
          set.isAi && t('common.ai'),
          set.isSample && t('common.sample'),
        ]}
      />
      {resumeId ? (
        <Text variant="label" tone="accent">
          {t('common.resume')}
        </Text>
      ) : firstScore ? (
        <Text variant="label" tone="secondary" tabular>
          {t('mocks.best', { score: firstScore.score, total: firstScore.total })}
        </Text>
      ) : (
        <Text variant="label" tone="muted">
          {t('mocks.notStarted')}
        </Text>
      )}
    </Card>
  );

  return (
    <Screen title={t('tab.mocks')} subtitle={t('mocks.subtitle')}>
      {data.pyq.length + data.model.length === 0 ? (
        <EmptyState icon="file-document-outline" title={t('mocks.empty')} />
      ) : null}

      <SectionTitle title={t('mocks.pyq')} />
      <Text variant="caption" tone="secondary">
        {data.pyq.length ? t('mocks.pyqHint') : t('mocks.noPyq')}
      </Text>
      {data.pyq.map(paper)}

      {data.model.length ? (
        <>
          <SectionTitle title={t('mocks.model')} />
          <Text variant="caption" tone="secondary">
            {t('mocks.modelHint', { pattern: examPatternText(profile) })}
          </Text>
          {data.model.map(paper)}
        </>
      ) : null}
    </Screen>
  );
}
