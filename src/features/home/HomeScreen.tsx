import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useQuery } from '@/db/useQuery';
import { topicLabel } from '@/domain/content/taxonomy';
import { seededRandom } from '@/domain/practice/selection';
import { t } from '@/i18n';
import { diffDays, toDayKey } from '@/lib/day';
import { attemptRepo } from '@/repositories/attemptRepo';
import { cardProgressRepo } from '@/repositories/cardProgressRepo';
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
  ProgressRing,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/ui';

import { LevelBar, StreakWeek } from '../shared/gamification';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function HomeScreen() {
  const router = useRouter();
  const settings = useSettings();
  const [refreshing, setRefreshing] = useState(false);
  const today = toDayKey();
  const game = settings.gamificationEnabled;

  const data = useQuery(() => {
    const sets = contentRepo.listSets();
    const cards = contentRepo.listCards();
    const progress = cardProgressRepo.all();
    const maxims = cards.filter((c) => c.topic === 'LEGAL_MAXIMS');
    const maxim = maxims.length ? maxims[Math.floor(seededRandom(today)() * maxims.length)] : undefined;
    const recent = sets.filter((s) => Date.now() - s.releaseAt < WEEK_MS && s.kind !== 'card_check');
    const newPaper = recent.find(
      (s) => (s.kind === 'mock' || s.kind === 'pyq_paper') && !attemptRepo.hasAttemptedSet(s.id),
    );
    return {
      inProgress: attemptRepo.inProgress(),
      due: revisionRepo.dueCount(today),
      challenge: sessionService.challengeStatus(today),
      game: gamificationService.summary(today),
      week: gamificationService.week(today),
      focus: analyticsService.focusTopics(1)[0],
      newPaper,
      newSets: recent.filter((s) => s.id !== newPaper?.id).slice(0, 3),
      unreadCards: cards.filter((c) => (progress.get(c.id)?.status ?? 'NEW') === 'NEW').length,
      notes: contentRepo.listMaterials().length,
      hasSample: sets.some((s) => s.isSample),
      maxim,
      announcement: contentRepo.activeAnnouncement(),
      pyqCount: contentRepo.pyqQuestionCount(),
      focusPyq: 0,
    };
  }, [today]);

  const daysLeft = diffDays(today, settings.examDate);
  const boardMode = isBoardModeActive(settings.boardModeRanges, today);
  const g = data.game;
  const goalLeft = Math.max(g.dailyTarget - g.practicedToday, 0);

  const open = (attemptId: string | null) => {
    if (attemptId) router.push(`/test/${attemptId}`);
  };

  // One clear next step: revision due → today's challenge → practice (weakest topic first).
  const next = data.due
    ? {
        label: t('home.startRevision', { n: data.due }),
        icon: 'cards-outline' as const,
        run: () => router.push('/revision'),
      }
    : data.challenge !== 'DONE'
      ? {
          label: t('home.startChallenge'),
          icon: 'lightning-bolt' as const,
          run: () => open(sessionService.startDailyChallenge(today)),
        }
      : {
          label: data.focus
            ? `${t('home.startPractice')} · ${topicLabel(data.focus)}`
            : t('home.startPractice'),
          icon: 'pencil' as const,
          run: () =>
            open(
              sessionService.startPractice({
                count: 10,
                topic: data.focus,
                title: data.focus ? topicLabel(data.focus) : t('tab.practice'),
              }),
            ),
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

      {/* Today: goal ring, streak and the one next step */}
      <Card>
        <Row gap={16}>
          <ProgressRing
            value={g.practicedToday / g.dailyTarget}
            color={goalLeft === 0 ? 'success' : 'primary'}
            accessibilityLabel={t('home.practiceTarget', { done: g.practicedToday, target: g.dailyTarget })}>
            <Text variant="heading">{Math.min(g.practicedToday, g.dailyTarget)}</Text>
            <Text variant="caption" tone="muted">
              / {g.dailyTarget}
            </Text>
          </ProgressRing>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="label" tone="muted">
              {t('home.goal')}
            </Text>
            <Text variant="heading">
              {goalLeft === 0 ? t('home.goalDone') : t('home.goalLeft', { n: goalLeft })}
            </Text>
            {game ? (
              <Row gap={6}>
                <Icon name="fire" color="accent" size={18} />
                <Text variant="label" tone="accent">
                  {g.streak.current ? t('home.streak', { n: g.streak.current }) : t('game.startStreak')}
                </Text>
                {g.xpToday ? <Pill label={`+${g.xpToday} XP`} tone="accent" /> : null}
              </Row>
            ) : null}
            {boardMode ? <Pill label={t('home.boardMode')} tone="accent" /> : null}
          </View>
        </Row>
        {game ? <StreakWeek days={data.week} /> : null}
        <Button label={next.label} icon={next.icon} onPress={next.run} />
      </Card>

      {data.newPaper || data.unreadCards || data.newSets.length ? (
        <>
          <SectionTitle title={t('home.newForYou')} />
          <Card>
            {data.newPaper ? (
              <ListRow
                icon="file-document-edit-outline"
                title={t('home.newPaper', { title: data.newPaper.title })}
                subtitle={t('common.questions', { n: data.newPaper.questionCount })}
                onPress={() => router.push(`/instructions/${data.newPaper!.id}`)}
              />
            ) : null}
            {data.unreadCards ? (
              <ListRow
                icon="cards-outline"
                title={t('home.newCards', { n: data.unreadCards })}
                subtitle={data.notes ? t('home.plusNotes', { n: data.notes }) : undefined}
                onPress={() => router.push('/learn')}
              />
            ) : null}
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

      <SectionTitle title={t('home.today')} />
      <Card>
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
            onPress={() =>
              open(sessionService.startPractice({ source: 'PYQ', count: 10, title: 'PYQ drill' }))
            }
          />
        ) : null}
      </Card>

      {game ? (
        <Card onPress={() => router.push('/achievements')} accessibilityLabel={t('game.achievements')}>
          <LevelBar
            title={g.level.level.title}
            progress={g.level.progress}
            nextTitle={g.level.next?.title ?? null}
            xpToNext={g.level.next ? Math.max(g.level.next.minXp - g.xpTotal, 0) : null}
            xp={g.xpTotal}
          />
          <Text variant="label" tone="primary">
            {t('game.seeAchievements')}
          </Text>
        </Card>
      ) : null}

      <SectionTitle title={t('home.focus')} />
      {data.focus ? (
        <Card onPress={() => router.push(`/topic/${data.focus}`)}>
          <Text variant="bodyStrong">{topicLabel(data.focus)}</Text>
          <Text tone="muted" variant="caption">
            {t('topic.cards')} → {t('topic.practise')}
          </Text>
        </Card>
      ) : (
        <Card>
          <Text tone="muted">{t('home.focusEmpty')}</Text>
        </Card>
      )}

      {data.maxim ? (
        <>
          <SectionTitle title={t('home.maxim')} />
          <Card tone="accent" onPress={() => router.push(`/card/${data.maxim!.id}`)}>
            <Bilingual text={data.maxim.title} mode={settings.contentLanguage} variant="bodyStrong" />
            <Bilingual text={data.maxim.remember} mode={settings.contentLanguage} />
          </Card>
        </>
      ) : null}

      {data.hasSample ? (
        <Text variant="caption" tone="muted">
          {t('home.sampleBanner')}
        </Text>
      ) : null}
    </Screen>
  );
}
