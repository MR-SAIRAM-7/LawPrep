import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
  ICON_SIZE,
  ListRow,
  Row,
  Screen,
  SectionTitle,
  SquareRow,
  spacing,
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
    };
  }, [today]);

  const daysLeft = diffDays(today, settings.examDate);
  const examDay = new Date(`${settings.examDate}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  // The countdown is the number that matters most here, so it is the title.
  const countdown =
    daysLeft < 0
      ? t('home.examPassed')
      : daysLeft === 0
        ? t('home.examToday')
        : daysLeft === 1
          ? t('home.countdownOne')
          : t('home.countdown', { n: daysLeft });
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
          icon: 'lightning-bolt-outline' as const,
          run: () => open(sessionService.startDailyChallenge(today)),
        }
      : {
          label: data.focus
            ? `${t('home.startPractice')} · ${topicLabel(data.focus)}`
            : t('home.startPractice'),
          icon: 'pencil-outline' as const,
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
      title={countdown}
      titleVariant={daysLeft < 0 ? 'display' : 'figure'}
      subtitle={daysLeft < 0 ? t('home.examPassedHint') : t('home.countdownSub', { date: examDay })}
      onRefresh={refresh}
      refreshing={refreshing}
      right={
        <Pressable
          onPress={() => router.push('/settings')}
          hitSlop={12}
          style={styles.settings}
          accessibilityLabel={t('settings.title')}>
          <Icon name="cog-outline" size={ICON_SIZE.action} />
        </Pressable>
      }>
      {data.announcement ? (
        <Card tone="raised">
          <Text variant="bodyStrong">{data.announcement.title}</Text>
          {data.announcement.body ? <Text tone="secondary">{data.announcement.body}</Text> : null}
        </Card>
      ) : null}

      {data.inProgress ? (
        <Card tone="raised" onPress={() => open(data.inProgress!.id)}>
          <Row gap={spacing.md}>
            <Icon name="play-circle-outline" />
            <Text style={styles.flex} numberOfLines={2}>
              {t('home.resumeTitle', { title: data.inProgress.title })}
            </Text>
            <Text tone="accent" variant="label">
              {t('common.resume')}
            </Text>
          </Row>
        </Card>
      ) : null}

      {/* Today: the goal as one square per question, the streak week, and the one next step */}
      <Card style={styles.today}>
        <View style={styles.group}>
          <Row>
            <View style={styles.flex}>
              <Text variant="caption" tone="muted">
                {t('home.goal')}
              </Text>
              <Text variant="heading">
                {goalLeft === 0 ? t('home.goalDone') : t('home.goalLeft', { n: goalLeft })}
              </Text>
            </View>
            <Text variant="label" tone="secondary" tabular>
              {Math.min(g.practicedToday, g.dailyTarget)} / {g.dailyTarget}
            </Text>
          </Row>
          <SquareRow
            total={g.dailyTarget}
            done={g.practicedToday}
            color={goalLeft === 0 ? 'success' : 'accent'}
            accessibilityLabel={t('home.practiceTarget', { done: g.practicedToday, target: g.dailyTarget })}
          />
          {boardMode ? (
            <Text variant="caption" tone="warning">
              {t('home.boardMode')}
            </Text>
          ) : null}
        </View>

        {game ? (
          <View style={styles.group}>
            <Row>
              <Icon name="fire" color="textMuted" />
              <Text tone="secondary" style={styles.flex}>
                {g.streak.current ? t('home.streak', { n: g.streak.current }) : t('game.startStreak')}
              </Text>
              {g.xpToday ? (
                <Text variant="label" tone="secondary" tabular>
                  {t('game.gained', { n: g.xpToday })}
                </Text>
              ) : null}
            </Row>
            <StreakWeek days={data.week} />
          </View>
        ) : null}

        <Button label={next.label} icon={next.icon} onPress={next.run} />
      </Card>

      {data.newPaper || data.unreadCards || data.newSets.length ? (
        <>
          <SectionTitle title={t('home.newForYou')} />
          <Card list>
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
                icon="file-document-outline"
                title={s.title}
                subtitle={t('common.questions', { n: s.questionCount })}
                onPress={() => router.push(`/instructions/${s.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle title={t('home.today')} />
      <Card list>
        <ListRow
          icon="cards-outline"
          title={data.due ? t('home.revisionDue', { n: data.due }) : t('home.revisionNone')}
          onPress={data.due ? () => router.push('/revision') : undefined}
        />
        <ListRow
          icon={data.challenge === 'DONE' ? 'check-circle-outline' : 'lightning-bolt-outline'}
          iconColor={data.challenge === 'DONE' ? 'success' : 'textMuted'}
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
          <Text variant="label" tone="accent">
            {t('game.seeAchievements')}
          </Text>
        </Card>
      ) : null}

      <SectionTitle title={t('home.focus')} />
      {data.focus ? (
        <Card list>
          <ListRow
            icon="target"
            title={topicLabel(data.focus)}
            subtitle={t('home.focusHint')}
            onPress={() => router.push(`/topic/${data.focus}`)}
          />
        </Card>
      ) : (
        <Card>
          <Text tone="secondary">{t('home.focusEmpty')}</Text>
        </Card>
      )}

      {data.maxim ? (
        <>
          <SectionTitle title={t('home.maxim')} />
          <Card onPress={() => router.push(`/card/${data.maxim!.id}`)} style={styles.maxim}>
            <Bilingual text={data.maxim.title} mode={settings.contentLanguage} variant="quote" />
            <Bilingual text={data.maxim.remember} mode={settings.contentLanguage} tone="secondary" />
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  settings: { paddingTop: spacing.md },
  today: { gap: spacing.xl, padding: 20 },
  group: { gap: spacing.md },
  maxim: { gap: spacing.sm, padding: 20 },
});
