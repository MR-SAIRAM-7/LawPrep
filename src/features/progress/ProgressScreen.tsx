import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useQuery } from '@/db/useQuery';
import type { FactScope } from '@/domain/analytics/facts';
import { SECTION_LABELS, topicLabel } from '@/domain/content/taxonomy';
import { ERROR_TAG_LABELS, ERROR_TAGS } from '@/domain/exam/types';
import { t } from '@/i18n';
import { analyticsService } from '@/services/analyticsService';
import { gamificationService } from '@/services/gamificationService';
import { useSettings } from '@/stores/settings';

import { TIER_LABEL } from '../shared/display';
import {
  accuracyColor,
  BarRow,
  Card,
  ChipGroup,
  EmptyState,
  LineChart,
  ListRow,
  pct,
  Row,
  Screen,
  SectionTitle,
  Stat,
  Text,
} from '@/ui';

export function ProgressScreen() {
  const router = useRouter();
  const [scope, setScope] = useState<FactScope>('FIRST');
  const p = useQuery(() => analyticsService.progress(scope), [scope]);
  const game = useSettings((s) => s.gamificationEnabled);
  const badges = useQuery(() => {
    const { list } = gamificationService.achievements();
    return { earned: list.filter((a) => a.earned).length, total: list.length };
  }, []);

  const wrongTotal = ERROR_TAGS.reduce((s, tag) => s + p.errorTags[tag], 0) + p.errorTags.UNTAGGED;

  return (
    <Screen title={t('tab.progress')} subtitle={t('progress.subtitle')}>
      <ChipGroup
        options={[
          { value: 'FIRST' as const, label: t('progress.first') },
          { value: 'ALL' as const, label: t('progress.all') },
        ]}
        value={scope}
        onChange={setScope}
      />

      {game ? (
        <Card list>
          <ListRow
            icon="trophy-outline"
            title={t('progress.achievements')}
            subtitle={t('game.achievementsSubtitle')}
            right={`${badges.earned}/${badges.total}`}
            onPress={() => router.push('/achievements')}
          />
        </Card>
      ) : null}

      {p.overall.attempted === 0 ? (
        <EmptyState icon="chart-line" title={t('progress.empty')} />
      ) : (
        <>
          <Card>
            <Row>
              <Stat label={t('progress.answered')} value={String(p.overall.attempted)} />
              <Stat label={t('progress.accuracy')} value={pct(p.overall.accuracy)} />
              <Stat label={t('progress.active7')} value={`${p.consistency.last7}/7`} />
            </Row>
          </Card>

          <SectionTitle title={t('progress.trend')} />
          <Card>
            {p.trend.length ? (
              <LineChart
                values={p.trend.map((x) => x.percent)}
                secondary={p.trend.map((x) => x.movingAvg)}
                accessibilityLabel={`Mock scores: ${p.trend.map((x) => pct(x.percent)).join(', ')}`}
              />
            ) : (
              <Text tone="secondary">{t('progress.trendEmpty')}</Text>
            )}
          </Card>

          <SectionTitle title={t('progress.sections')} />
          <Card>
            {p.sections.map((s) => (
              <BarRow
                key={s.section}
                label={`${SECTION_LABELS[s.section].part} · ${SECTION_LABELS[s.section].title}`}
                value={s.accuracy}
                detail={`${s.correct}/${s.attempted}`}
                color={accuracyColor(s.accuracy)}
              />
            ))}
          </Card>

          <SectionTitle title={t('progress.topics')} />
          <Card list>
            {p.topics.slice(0, 10).map((topic) => (
              <ListRow
                key={topic.topic}
                title={topicLabel(topic.topic)}
                subtitle={`${pct(topic.accuracy)} · ${topic.correct}/${topic.attempted}`}
                right={topic.tier !== 'NONE' ? TIER_LABEL[topic.tier] : undefined}
                onPress={() => router.push(`/topic/${topic.topic}`)}
              />
            ))}
          </Card>

          {wrongTotal > 0 ? (
            <>
              <SectionTitle title={t('progress.errors')} />
              <Card>
                {[...ERROR_TAGS, 'UNTAGGED' as const].map((tag) => (
                  <BarRow
                    key={tag}
                    label={tag === 'UNTAGGED' ? 'Not tagged yet' : ERROR_TAG_LABELS[tag]}
                    value={p.errorTags[tag] / wrongTotal}
                    detail={String(p.errorTags[tag])}
                    color="neutral"
                  />
                ))}
              </Card>
            </>
          ) : null}

          <SectionTitle title={t('progress.confidence')} />
          <Card>
            {/* Only the findings that exist; a zero says nothing worth reading. */}
            {p.confidence.SURE.wrong ? (
              <Text>{t('progress.sureWrong', { n: p.confidence.SURE.wrong })}</Text>
            ) : null}
            {p.confidence.GUESS.correct ? (
              <Text tone="secondary">{t('progress.luckyGuess', { n: p.confidence.GUESS.correct })}</Text>
            ) : null}
            {p.slowWrong.length ? (
              <Text tone="secondary">{t('progress.slowWrong', { n: p.slowWrong.length })}</Text>
            ) : null}
            {!p.confidence.SURE.wrong && !p.confidence.GUESS.correct && !p.slowWrong.length ? (
              <Text tone="secondary">{t('progress.confidenceEmpty')}</Text>
            ) : null}
          </Card>
        </>
      )}
    </Screen>
  );
}
