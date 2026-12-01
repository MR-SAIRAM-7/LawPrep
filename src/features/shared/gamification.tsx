/** Shared pieces of the game layer: streak week, level bar, achievement tiles, session rewards. */
import { StyleSheet, View } from 'react-native';

import type { AchievementProgress } from '@/domain/gamification/achievements';
import { t } from '@/i18n';
import type { SessionReward } from '@/services/gamificationService';
import { Card, Icon, ProgressBar, Row, Text, radius, spacing, useTheme, type IconName } from '@/ui';

const TIER_LABEL: Record<string, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

/** Seven answer-sheet squares, oldest to today; filled when the day counted toward the streak. */
export function StreakWeek({
  days,
}: {
  days: { day: string; label: string; done: boolean; isToday: boolean }[];
}) {
  const { colors } = useTheme();
  return (
    <Row gap={spacing.sm}>
      {days.map((d) => (
        <View key={d.day} style={styles.dayCol} accessibilityLabel={`${d.day}${d.done ? ', counted' : ''}`}>
          <View
            style={[
              styles.day,
              {
                backgroundColor: d.done ? colors.accent : colors.surfaceAlt,
                borderColor: d.isToday && !d.done ? colors.accent : 'transparent',
              },
            ]}>
            {d.done ? <Icon name="check" size={14} color="onAccent" /> : null}
          </View>
          <Text variant="caption" tone={d.isToday ? 'default' : 'muted'}>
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
  linked,
}: {
  title: string;
  progress: number;
  nextTitle: string | null;
  xpToNext: number | null;
  xp: number;
  /** Shows a chevron when the bar sits in a card that opens Achievements. */
  linked?: boolean;
}) {
  return (
    <View style={styles.level}>
      <Row>
        <Icon name="scale-balance" color="textMuted" />
        <Text variant="bodyStrong" style={styles.flex}>
          {title}
        </Text>
        <Text variant="label" tone="secondary" tabular>
          {t('game.xp', { n: xp })}
        </Text>
        {linked ? <Icon name="chevron-right" color="textMuted" /> : null}
      </Row>
      <ProgressBar value={progress} />
      <Text variant="caption" tone="muted" tabular>
        {nextTitle && xpToNext != null
          ? t('game.toNext', { n: xpToNext, title: nextTitle })
          : t('game.topLevel')}
      </Text>
    </View>
  );
}

export function AchievementTile({ a }: { a: AchievementProgress }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.tile, { borderColor: colors.border, backgroundColor: colors.surface }]}
      accessibilityLabel={`${a.def.title}: ${a.def.description}${a.earned ? ', earned' : `, ${a.current} of ${a.def.target}`}`}>
      <View style={[styles.badge, { backgroundColor: a.earned ? colors.accentSoft : colors.surfaceAlt }]}>
        <Icon name={a.def.icon as IconName} size={22} color={a.earned ? 'accent' : 'textMuted'} />
      </View>
      <View style={styles.tileText}>
        <Text variant="label" numberOfLines={2}>
          {a.def.title}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={2}>
          {a.def.description}
        </Text>
      </View>
      {a.earned ? (
        <Text variant="caption" tone="accent">
          {t('game.earned')} · {TIER_LABEL[a.def.tier] ?? a.def.tier}
        </Text>
      ) : (
        <View style={styles.tileProgress}>
          <ProgressBar value={a.progress} height={4} />
          <Text variant="caption" tone="muted" tabular>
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
      style={[styles.unlock, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${t('game.unlocked')}: ${a.title}. ${a.description}`}>
      <View style={[styles.unlockIcon, { backgroundColor: colors.accentSoft }]}>
        <Icon name={a.icon as IconName} color="accent" />
      </View>
      <View style={styles.flex}>
        <Text variant="caption" tone="accent">
          {t('game.unlocked')}
        </Text>
        <Text variant="bodyStrong">{a.title}</Text>
        <Text variant="caption" tone="muted">
          {a.description}
        </Text>
      </View>
      {onPress ? (
        <Text variant="label" tone="accent" onPress={onPress} accessibilityRole="link">
          {t('common.view')}
        </Text>
      ) : null}
    </View>
  );
}

/** What a session earned: XP, level, streak, new achievements. */
export function RewardsCard({
  reward,
  onAchievements,
}: {
  reward: SessionReward;
  onAchievements: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card>
      <View>
        <Text variant="title" tabular>
          {t('game.gained', { n: reward.xpGained })}
        </Text>
        <Text variant="caption" tone="muted">
          {reward.leveledUp ? t('game.levelUp', { title: reward.levelAfter }) : reward.levelAfter}
        </Text>
      </View>
      <View style={styles.lines}>
        {reward.lines.map((l) => (
          <Row key={l.label}>
            <Text tone="secondary" style={styles.flex}>
              {l.label}
            </Text>
            <Text variant="label" tone="secondary" tabular>
              +{l.amount}
            </Text>
          </Row>
        ))}
      </View>
      <View style={styles.level}>
        <ProgressBar value={reward.levelProgress} />
        <Text variant="caption" tone="muted" tabular>
          {reward.nextLevel && reward.xpToNext != null
            ? t('game.toNext', { n: reward.xpToNext, title: reward.nextLevel })
            : t('game.topLevel')}
        </Text>
      </View>
      <View style={[styles.streakLine, { backgroundColor: colors.surfaceAlt }]}>
        <Icon name="fire" color="textSecondary" />
        <Text style={styles.flex}>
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
      <Text variant="label" tone="accent" onPress={onAchievements} accessibilityRole="link">
        {t('game.seeAchievements')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dayCol: { alignItems: 'center', gap: spacing.xs, flex: 1 },
  day: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  level: { gap: spacing.sm },
  lines: { gap: spacing.xs },
  tile: {
    width: '48%',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  tileText: { gap: 2 },
  tileProgress: { gap: spacing.xs },
  badge: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  streakLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  unlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  unlockIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
