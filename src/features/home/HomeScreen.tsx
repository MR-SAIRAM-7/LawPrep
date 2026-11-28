import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { useQuery } from '@/db/useQuery';
import { TOPIC_LABELS } from '@/domain/content/taxonomy';
import { seededRandom } from '@/domain/practice/selection';
import { t } from '@/i18n';
import { diffDays, toDayKey } from '@/lib/day';
import { attemptRepo } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { revisionRepo } from '@/repositories/revisionRepo';
import { analyticsService } from '@/services/analyticsService';
import { gamificationService } from '@/services/gamificationService';
import { sessionService } from '@/services/sessionService';
import { syncService } from '@/services/syncService';
import { isBoardModeActive, useSettings } from '@/stores/settings';
import {
  Bilingual,
  Button,
  Card,
  Icon,
  ListRow,
  Pill,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/ui';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function HomeScreen() {
  const router = useRouter();
  const settings = useSettings();
  const [refreshing, setRefreshing] = useState(false);
  const today = toDayKey();

  const data = useQuery(() => {
    const sets = contentRepo.listSets();
    const maxims = contentRepo.listCards({ topic: 'LEGAL_MAXIMS' });
    const maxim = maxims.length ? maxims[Math.floor(seededRandom(today)() * maxims.length)] : undefined;
    const focus = analyticsService.focusTopics(1)[0];
    return {
      inProgress: attemptRepo.inProgress(),
      due: revisionRepo.dueCount(today),
      challenge: sessionService.challengeStatus(today),
      game: gamificationService.summary(today),
      focus,
      newSets: sets.filter((s) => Date.now() - s.releaseAt < WEEK_MS && s.kind !== 'card_check').slice(0, 3),
      hasSample: sets.some((s) => s.isSample),
      maxim,
      announcement: contentRepo.activeAnnouncement(),
      pyqCount: contentRepo.pyqQuestionCount(),
      focusPyq: focus ? contentRepo.questionPool({ topic: focus, pyqOnly: true }).length : 0,
    };
  }, [today]);

  const daysLeft = diffDays(today, settings.examDate);
  const boardMode = isBoardModeActive(settings.boardModeRanges, today);

  const open = (attemptId: string | null) => {
    if (attemptId) router.push(`/test/${attemptId}`);
  };

  const refresh = async () => {
    setRefreshing(true);
    await syncService.sync({ force: true });
    setRefreshing(false);
  };

  return (
    <Screen
      title={t('app.name')}
      subtitle={daysLeft >= 0 ? t('home.daysLeft', { n: daysLeft }) : t('home.examPassed')}
      onRefresh={refresh}
      refreshing={refreshing}
      right={
        <Pressable
          onPress={() => router.push('/settings')}
          hitSlop={12}
          accessibilityLabel={t('settings.title')}>
          <Icon name="cog-outline" size={26} />
        </Pressable>
      }>
      {data.hasSample ? (
        <Card tone="accent">
          <Text variant="label">{t('home.sampleBanner')}</Text>
        </Card>
      ) : null}

      {data.announcement ? (
        <Card tone="primary">
          <Text variant="bodyStrong">{data.announcement.title}</Text>
          {data.announcement.body ? <Text tone="muted">{data.announcement.body}</Text> : null}
        </Card>
      ) : null}

      {data.inProgress ? (
        <Card tone="primary" onPress={() => open(data.inProgress!.id)}>
          <Row>
            <Icon name="play-circle-outline" color="primary" />
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {t('home.resumeTitle', { title: data.inProgress.title })}
            </Text>
            <Text tone="primary" variant="label">
              {t('common.resume')}
            </Text>
          </Row>
        </Card>
      ) : null}

      <SectionTitle title={t('home.today')} />
      <Card>
        {boardMode ? <Pill label={t('home.boardMode')} tone="accent" /> : null}
        <ListRow
          icon="cards-outline"
          title={data.due ? t('home.revisionDue', { n: data.due }) : t('home.revisionNone')}
          onPress={data.due ? () => router.push('/revision') : undefined}
        />
        <ListRow
          icon={data.challenge === 'DONE' ? 'check-decagram' : 'lightning-bolt-outline'}
          title={data.challenge === 'DONE' ? t('home.challengeDone') : t('home.challenge')}
          onPress={
            data.challenge === 'DONE' ? undefined : () => open(sessionService.startDailyChallenge(today))
          }
        />
        {data.pyqCount ? (
          <ListRow
            icon="history"
            title={t('home.pyqDrill')}
            subtitle={data.focus && data.focusPyq >= 5 ? TOPIC_LABELS[data.focus] : undefined}
            onPress={() =>
              open(
                sessionService.startPractice({
                  source: 'PYQ',
                  count: 10,
                  topic: data.focus && data.focusPyq >= 5 ? data.focus : undefined,
                  title: 'PYQ drill',
                }),
              )
            }
          />
        ) : null}
        <Text variant="label" tone="muted">
          {t('home.practiceTarget', { done: data.game.practicedToday, target: data.game.dailyTarget })}
        </Text>
        <ProgressBar value={data.game.practicedToday / data.game.dailyTarget} color="success" />
      </Card>

      {settings.gamificationEnabled ? (
        <Card>
          <Row>
            <Icon name="fire" color="accent" />
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {t('home.streak', { n: data.game.streak.current })}
            </Text>
            {data.game.streak.tokensAvailable ? (
              <Pill label={t('home.tokens', { n: data.game.streak.tokensAvailable })} />
            ) : null}
          </Row>
          <Text variant="label" tone="muted">
            {t('home.level', { title: data.game.level.level.title, xp: data.game.xpTotal })}
          </Text>
          <ProgressBar value={data.game.level.progress} color="accent" />
        </Card>
      ) : null}

      <SectionTitle title={t('home.focus')} />
      {data.focus ? (
        <Card onPress={() => router.push(`/topic/${data.focus}`)}>
          <Text variant="bodyStrong">{TOPIC_LABELS[data.focus]}</Text>
          <Text tone="muted" variant="caption">
            {t('topic.cards')} → {t('topic.practise')}
          </Text>
        </Card>
      ) : (
        <Card>
          <Text tone="muted">{t('home.focusEmpty')}</Text>
          <Button label={t('practice.start')} variant="secondary" onPress={() => router.push('/practice')} />
        </Card>
      )}

      {data.newSets.length ? (
        <>
          <SectionTitle title={t('home.newSets')} />
          <Card>
            {data.newSets.map((s) => (
              <ListRow
                key={s.id}
                icon="new-box"
                title={s.title}
                subtitle={t('common.questions', { n: s.questionCount })}
                onPress={() => router.push(`/instructions/${s.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}

      {data.maxim ? (
        <>
          <SectionTitle title={t('home.maxim')} />
          <Card tone="accent" onPress={() => router.push(`/card/${data.maxim!.id}`)}>
            <Bilingual text={data.maxim.title} mode={settings.contentLanguage} variant="bodyStrong" />
            <Bilingual text={data.maxim.remember} mode={settings.contentLanguage} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
