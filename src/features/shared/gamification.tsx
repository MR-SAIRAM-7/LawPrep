/** Shared pieces of the game layer: streak week, level bar, achievement tiles, session rewards. */
import { StyleSheet, View } from 'react-native';

import type { AchievementProgress } from '@/domain/gamification/achievements';
import { t } from '@/i18n';
import type { SessionReward } from '@/services/gamificationService';
import { Card, Icon, ProgressBar, Row, Text, radius, spacing, useTheme, type IconName } from '@/ui';

const TIER_COLOR = { bronze: 'accent', silver: 'primary', gold: 'success' } as const;

/** Seven dots, oldest to today; filled when the day counted toward the streak. */
export function StreakWeek({
  days,
}: {
  days: { day: string; label: string; done: boolean; isToday: boolean }[];
}) {
  const { colors } = useTheme();
  return (
    <Row gap={6}>
      {days.map((d) => (
        <View key={d.day} style={styles.dayCol} accessibilityLabel={`${d.day}${d.done ? ', counted' : ''}`}>
          <View
            style={[
              styles.dot,
              {
                backgroundColor: d.done ? colors.accent : colors.surfaceAlt,
                borderColor: d.isToday ? colors.accent : 'transparent',
              },
            ]}>
            {d.done ? <Icon name="fire" size={14} color="onPrimary" /> : null}
          </View>
          <Text variant="caption" tone={d.isToday ? 'accent' : 'muted'}>
            {d.label}
          </Text>
        </View>
      ))}
    </Row>
  );
}

export function LevelBar({
  title,
  progress,
  nextTitle,
  xpToNext,
  xp,
}: {
  title: string;
  progress: number;
  nextTitle: string | null;
  xpToNext: number | null;
  xp: number;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Row>
        <Icon name="star-four-points-outline" color="primary" size={18} />
        <Text variant="label" style={{ flex: 1 }}>
          {title}
        </Text>
        <Text variant="caption" tone="muted">
          {t('game.xp', { n: xp })}
        </Text>
      </Row>
      <ProgressBar value={progress} color="primary" />
      <Text variant="caption" tone="muted">
        {nextTitle && xpToNext != null
          ? t('game.toNext', { n: xpToNext, title: nextTitle })
          : t('game.topLevel')}
      </Text>
    </View>
  );
}

export function AchievementTile({ a }: { a: AchievementProgress }) {
  const { colors } = useTheme();
  const tone = TIER_COLOR[a.def.tier];
  return (
    <View
      style={[
        styles.tile,
        { borderColor: a.earned ? colors[tone] : colors.border, backgroundColor: colors.surface },
      ]}
      accessibilityLabel={`${a.def.title}: ${a.def.description}${a.earned ? ', earned' : `, ${a.current} of ${a.def.target}`}`}>
      <View style={[styles.badge, { backgroundColor: a.earned ? colors[`${tone}Soft`] : colors.surfaceAlt }]}>
        <Icon name={a.def.icon as IconName} size={26} color={a.earned ? tone : 'textMuted'} />
      </View>
      <Text variant="label" align="center" numberOfLines={2}>
        {a.def.title}
      </Text>
      <Text variant="caption" tone="muted" align="center" numberOfLines={2}>
        {a.def.description}
      </Text>
      {a.earned ? (
        <Text variant="caption" tone={tone}>
          {t('game.earned')}
        </Text>
      ) : (
        <View style={{ alignSelf: 'stretch', gap: 2 }}>
          <ProgressBar value={a.progress} color={tone} />
          <Text variant="caption" tone="muted" align="center">
            {Math.min(a.current, a.def.target)}/{a.def.target}
          </Text>
        </View>
      )}
    </View>
  );
}

/** One newly unlocked achievement. */
export function UnlockBanner({
  a,
  onPress,
}: {
  a: { title: string; description: string; icon: string; tier: string };
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.unlock, { backgroundColor: colors.surface, borderColor: colors.accent }]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${t('game.unlocked')}: ${a.title}. ${a.description}`}>
      <Icon
        name={a.icon as IconName}
        color={TIER_COLOR[a.tier as keyof typeof TIER_COLOR] ?? 'accent'}
        size={26}
      />
      <View style={{ flex: 1 }}>
        <Text variant="label" tone="accent">
          {t('game.unlocked')}
        </Text>
        <Text variant="bodyStrong">{a.title}</Text>
        <Text variant="caption" tone="muted">
          {a.description}
        </Text>
      </View>
      {onPress ? (
        <Text variant="label" tone="primary" onPress={onPress} accessibilityRole="link">
          {t('common.view')}
        </Text>
      ) : null}
    </View>
  );
}

/** The celebration after a session: XP, level, streak, new achievements. */
export function RewardsCard({
  reward,
  onAchievements,
}: {
  reward: SessionReward;
  onAchievements: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card tone="accent">
      <Row>
        <Icon name="star-circle" color="accent" size={30} />
        <View style={{ flex: 1 }}>
          <Text variant="title">{t('game.gained', { n: reward.xpGained })}</Text>
          <Text variant="caption" tone="muted">
            {reward.leveledUp ? t('game.levelUp', { title: reward.levelAfter }) : reward.levelAfter}
          </Text>
        </View>
      </Row>
      {reward.lines.map((l) => (
        <Row key={l.label}>
          <Text variant="caption" style={{ flex: 1 }}>
            {l.label}
          </Text>
          <Text variant="label" tone="accent">
            +{l.amount}
          </Text>
        </Row>
      ))}
      <ProgressBar value={reward.levelProgress} color="accent" />
      <Text variant="caption" tone="muted">
        {reward.nextLevel && reward.xpToNext != null
          ? t('game.toNext', { n: reward.xpToNext, title: reward.nextLevel })
          : t('game.topLevel')}
      </Text>
      <View style={[styles.streakLine, { backgroundColor: colors.surface }]}>
        <Icon name="fire" color="accent" />
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {reward.todayCounts
            ? reward.streakExtended
              ? t('game.streakExtended', { n: reward.streak })
              : t('game.streakSafe', { n: reward.streak })
            : t('game.streakNeeds', { n: Math.max(reward.dailyTarget - reward.practicedToday, 0) })}
        </Text>
      </View>
      {reward.achievements.map((a) => (
        <UnlockBanner key={a.id} a={a} />
      ))}
      <Text variant="label" tone="primary" onPress={onAchievements} accessibilityRole="link">
        {t('game.seeAchievements')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  dayCol: { alignItems: 'center', gap: 2, flex: 1 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    width: '48%',
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
    alignItems: 'center',
  },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  streakLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  unlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
});
