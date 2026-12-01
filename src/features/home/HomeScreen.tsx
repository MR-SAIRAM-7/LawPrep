import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useQuery } from '@/db/useQuery';
import { localized } from '@/domain/content/schema';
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
  Divider,
  Icon,
  ICON_SIZE,
  ListRow,
  PlanStep,
  Row,
  Screen,
  SectionTitle,
  SquareRow,
  spacing,
  Text,
  type IconName,
} from '@/ui';

import { useContentLanguage } from '../shared/display';
import { LevelBar, StreakWeek } from '../shared/gamification';
import { nextUnread } from '../learn/reading';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface Step {
  key: string;
  title: string;
  detail?: string;
  done: boolean;
  /** The primary button's words when this is the next step. */
  cta: string;
  icon: IconName;
  run: () => void;
}

export function HomeScreen() {
  const router = useRouter();
  const settings = useSettings();
  const { primary } = useContentLanguage();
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
      nextCard: nextUnread(cards, progress),
      unreadCards: cards.filter((c) => (progress.get(c.id)?.status ?? 'NEW') === 'NEW').length,
      readToday: cardProgressRepo.readOn(today),
      wrong: attemptRepo.wrongQuestionIds().length,
      maxim,
      announcement: contentRepo.activeAnnouncement(),
      pyqCount: contentRepo.pyqQuestionCount(),
      hasSample: sets.some((s) => s.isSample),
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
  const goalDone = g.practicedToday >= g.dailyTarget;

  const open = (attemptId: string | null) => {
    if (attemptId) router.push(`/test/${attemptId}`);
  };
  const practiseFocus = () =>
    open(
      sessionService.startPractice({
        count: 10,
        topic: data.focus,
        title: data.focus ? topicLabel(data.focus) : t('tab.practice'),
      }),
    );

  // Today's plan, in the order that teaches best: what is due to be forgotten, the mixed
  // challenge, one new concept, then enough questions to meet the goal.
  const steps: Step[] = [];
  if (data.due) {
    steps.push({
      key: 'revise',
      title: t('plan.revise', { n: data.due }),
      detail: t('plan.reviseHint'),
      done: false,
      cta: t('home.startRevision', { n: data.due }),
      icon: 'cards-outline',
      run: () => router.push('/revision'),
    });
  }
  steps.push({
    key: 'challenge',
    title: data.challenge === 'IN_PROGRESS' ? t('plan.challengeResume') : t('plan.challenge'),
    detail: t('plan.challengeHint'),
    done: data.challenge === 'DONE',
    cta: data.challenge === 'IN_PROGRESS' ? t('plan.challengeResume') : t('home.startChallenge'),
    icon: 'lightning-bolt-outline',
    run: () => open(sessionService.startDailyChallenge(today)),
  });
  if (data.nextCard || data.readToday) {
    steps.push({
      key: 'read',
      title: t('plan.read'),
      detail: data.readToday
        ? t('plan.readDone', { n: data.readToday })
        : data.nextCard
          ? localized(data.nextCard.title, primary)
          : undefined,
      done: data.readToday > 0,
      cta: t('plan.readCta'),
      icon: 'book-open-page-variant-outline',
      run: () => data.nextCard && router.push(`/card/${data.nextCard.id}`),
    });
  }
  steps.push({
    key: 'goal',
    title: t('plan.goal', { n: g.dailyTarget }),
    detail: data.focus
      ? t('plan.goalFocus', {
          done: Math.min(g.practicedToday, g.dailyTarget),
          target: g.dailyTarget,
          topic: topicLabel(data.focus),
        })
      : t('plan.goalCount', { done: Math.min(g.practicedToday, g.dailyTarget), target: g.dailyTarget }),
    done: goalDone,
    cta: data.focus ? `${t('home.startPractice')} · ${topicLabel(data.focus)}` : t('home.startPractice'),
    icon: 'pencil-outline',
    run: practiseFocus,
  });
  const nextIndex = steps.findIndex((s) => !s.done);
  const next = nextIndex >= 0 ? steps[nextIndex] : undefined;
  const doneCount = steps.filter((s) => s.done).length;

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
          accessibilityRole="button"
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

      {/* Today's plan: each step is an answer-sheet square, ticked when done. */}
      <Card style={styles.today}>
        <Row>
          <Text variant="heading" accessibilityRole="header" style={styles.flex}>
            {t('plan.title')}
          </Text>
          <Text variant="label" tone="muted" tabular>
            {t('plan.progress', { done: doneCount, total: steps.length })}
          </Text>
        </Row>

        <View>
          {steps.map((s, i) => (
            <PlanStep
              key={s.key}
              title={s.title}
              detail={s.detail}
              state={s.done ? 'done' : i === nextIndex ? 'next' : 'todo'}
              onPress={s.run}>
              {s.key === 'goal' ? (
                <View style={styles.goalSquares}>
                  <SquareRow
                    total={g.dailyTarget}
                    done={g.practicedToday}
                    color={goalDone ? 'success' : 'accent'}
                    height={8}
                    accessibilityLabel={t('home.practiceTarget', {
                      done: g.practicedToday,
                      target: g.dailyTarget,
                    })}
                  />
                </View>
              ) : null}
            </PlanStep>
          ))}
        </View>

        {boardMode ? (
          <Text variant="caption" tone="warning">
            {t('home.boardMode')}
          </Text>
        ) : null}

        {next ? (
          <Button label={next.cta} icon={next.icon} onPress={next.run} />
        ) : (
          <View style={styles.allDone}>
            <Text tone="secondary">{t('plan.allDone')}</Text>
            <Button
              label={t('plan.more')}
              variant="secondary"
              icon="pencil-outline"
              onPress={practiseFocus}
            />
          </View>
        )}

        {game ? (
          <>
            <Divider />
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
          </>
        ) : null}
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

      <SectionTitle title={t('home.morePractice')} />
      <Card list>
        {data.focus ? (
          <ListRow
            icon="target"
            title={t('home.focusRow', { topic: topicLabel(data.focus) })}
            subtitle={t('home.focusHint')}
            onPress={() => router.push(`/topic/${data.focus}`)}
          />
        ) : null}
        {data.wrong ? (
          <ListRow
            icon="close-circle-outline"
            title={t('practice.wrong')}
            right={String(data.wrong)}
            onPress={() =>
              open(sessionService.startPractice({ source: 'WRONG', count: 30, title: t('practice.wrong') }))
            }
          />
        ) : null}
        {data.pyqCount ? (
          <ListRow
            icon="history"
            title={t('home.pyqDrill')}
            onPress={() =>
              open(sessionService.startPractice({ source: 'PYQ', count: 10, title: t('home.pyqDrillTitle') }))
            }
          />
        ) : null}
        {!data.focus ? (
          <ListRow icon="target" title={t('home.focus')} subtitle={t('home.focusEmpty')} />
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
            linked
          />
        </Card>
      ) : null}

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
  today: { gap: spacing.lg, padding: 20 },
  group: { gap: spacing.md },
  goalSquares: { paddingTop: spacing.sm },
  allDone: { gap: spacing.md },
  maxim: { gap: spacing.sm, padding: 20 },
});
