import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useQuery } from '@/db/useQuery';
import { t } from '@/i18n';
import { toDayKey } from '@/lib/day';
import { gamificationRepo } from '@/repositories/gamificationRepo';
import { gamificationService } from '@/services/gamificationService';
import { Card, Icon, Row, Screen, SectionTitle, Text, spacing } from '@/ui';

import { AchievementTile, LevelBar, StreakWeek } from '../shared/gamification';

const SPECIAL: Record<string, { title: string; icon: string }> = {
  FIRST_FULL_MOCK: { title: 'First full mock', icon: 'flag-checkered' },
  NO_BLANKS: { title: 'No blanks', icon: 'checkbox-multiple-marked-outline' },
  CAREFUL: { title: 'Careful', icon: 'eye-check-outline' },
  COMEBACK: { title: 'Comeback', icon: 'trending-up' },
};

/** Level, streak and every achievement with its progress. */
export function AchievementsScreen() {
  const today = toDayKey();
  const data = useQuery(() => {
    const summary = gamificationService.summary(today);
    const { list, next } = gamificationService.achievements(today);
    return { summary, list, next, week: gamificationService.week(today), special: gamificationRepo.badges() };
  }, [today]);

  const { summary, list, next, week, special } = data;
  const earned = list.filter((a) => a.earned).length;
  const nextAt = summary.level.next?.minXp;

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('game.achievements') }} />
      <Text tone="secondary">{t('game.achievementsSubtitle')}</Text>

      <Card>
        <LevelBar
          title={summary.level.level.title}
          progress={summary.level.progress}
          nextTitle={summary.level.next?.title ?? null}
          xpToNext={nextAt != null ? Math.max(nextAt - summary.xpTotal, 0) : null}
          xp={summary.xpTotal}
        />
      </Card>

      <Card>
        <Row gap={spacing.md}>
          <Icon name="fire" color="textMuted" />
          <View style={{ flex: 1 }}>
            <Text variant="heading">
              {summary.streak.current
                ? t('home.streak', { n: summary.streak.current })
                : t('game.startStreak')}
            </Text>
            <Text variant="caption" tone="muted">
              {t('game.streakBest', { n: summary.streak.longest })}
            </Text>
          </View>
          {summary.streak.tokensAvailable ? (
            <Text variant="label" tone="secondary" tabular>
              {t('game.tokens', { n: summary.streak.tokensAvailable })}
            </Text>
          ) : null}
        </Row>
        <StreakWeek days={week} />
        <Text variant="caption" tone="muted">
          {t('game.tokensHint')}
        </Text>
      </Card>

      {next ? (
        <>
          <SectionTitle title={t('game.nextUp')} />
          <Card>
            <Row gap={spacing.md}>
              <Icon name={next.def.icon as never} color="accent" />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{next.def.title}</Text>
                <Text variant="caption" tone="muted" tabular>
                  {next.def.description} · {Math.min(next.current, next.def.target)}/{next.def.target}
                </Text>
              </View>
            </Row>
          </Card>
        </>
      ) : null}

      <SectionTitle title={`${t('game.achievements')} · ${earned}/${list.length}`} />
      <View style={styles.grid}>
        {[...list]
          .sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress - a.progress)
          .map((a) => (
            <AchievementTile key={a.def.id} a={a} />
          ))}
      </View>

      {special.length ? (
        <>
          <SectionTitle title={t('game.special')} />
          <Card>
            {special.map((b) => (
              <Row key={b.key} gap={spacing.md}>
                <Icon name={(SPECIAL[b.badgeId]?.icon ?? 'medal-outline') as never} color="accent" />
                <Text style={{ flex: 1 }}>{SPECIAL[b.badgeId]?.title ?? b.badgeId}</Text>
                <Text variant="caption" tone="muted">
                  {new Date(b.awardedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </Text>
              </Row>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md },
});
