/** Small layout and display helpers used across screens. */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { SquareRow, type SquareState } from './Squares';
import { Text } from './Text';
import { spacing, TOUCH_TARGET, useTheme, type Palette } from './theme';

export function Row({
  children,
  gap = spacing.sm,
  wrap,
  align,
}: {
  children: ReactNode;
  gap?: number;
  wrap?: boolean;
  /** Cross-axis alignment; defaults to centred. Use `flex-start` for bullet lists. */
  align?: 'center' | 'flex-start';
}) {
  return (
    <View style={[styles.row, { gap }, wrap && styles.wrap, align ? { alignItems: align } : null]}>
      {children}
    </View>
  );
}

/**
 * Heading for the group that follows. Inside a screen (16 between children) it sits 32 below
 * the previous group and 12 above its own, so it reads as part of what it names.
 */
export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <Text variant="heading" accessibilityRole="header" style={styles.flex}>
        {title}
      </Text>
      {action}
    </View>
  );
}

/** A figure and what it counts. Several sit side by side in a card. */
export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="title" tabular>
        {value}
      </Text>
      {hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** Quiet meta line: "Part A · Constitution · Previous-year question". Empty parts are skipped. */
export function Meta({
  items,
  tone = 'muted',
}: {
  /** Falsy parts (including `0 && …`) are dropped. */
  items: (string | 0 | null | undefined | false)[];
  tone?: 'muted' | 'secondary';
}) {
  const text = items.filter(Boolean).join('  ·  ');
  if (!text) return null;
  return (
    <Text variant="caption" tone={tone}>
      {text}
    </Text>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: keyof Palette;
  /** Trailing content; a count or status as quiet text. */
  right?: ReactNode;
  /** Small answer-sheet squares under the text, e.g. the cards read in a topic. */
  squares?: readonly SquareState[];
  onPress?: () => void;
}

export function ListRow({
  title,
  subtitle,
  icon,
  iconColor = 'textMuted',
  right,
  squares,
  onPress,
}: ListRowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {icon ? (
        <View style={styles.iconBox}>
          <Icon name={icon} color={iconColor} />
        </View>
      ) : null}
      <View style={[styles.flex, styles.rowText]}>
        <Text>{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
        {squares?.length ? (
          <View style={styles.rowSquares}>
            <SquareRow states={squares} size={8} />
          </View>
        ) : null}
      </View>
      {typeof right === 'string' ? (
        <Text variant="label" tone="muted" tabular>
          {right}
        </Text>
      ) : (
        right
      )}
      {onPress ? <Icon name="chevron-right" color="textMuted" /> : null}
    </>
  );
  if (!onPress) return <View style={styles.listRow}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

type StepState = 'done' | 'next' | 'todo';

/**
 * One step of today's plan: an answer-sheet square that is ticked when the step is done,
 * outlined in ink when it is the next one, and empty after that.
 */
export function PlanStep({
  title,
  detail,
  state,
  onPress,
  children,
}: {
  title: string;
  detail?: string;
  state: StepState;
  onPress?: () => void;
  /** Extra content under the text, such as the goal's squares. */
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const done = state === 'done';
  const content = (
    <>
      <View
        style={[
          styles.stepBox,
          done
            ? { backgroundColor: colors.success, borderColor: colors.success }
            : { borderColor: state === 'next' ? colors.accent : colors.borderStrong },
        ]}>
        {done ? <Icon name="check" size={14} color="onAccent" /> : null}
      </View>
      <View style={[styles.flex, styles.stepText]}>
        <Text tone={done ? 'muted' : 'default'} variant={state === 'next' ? 'bodyStrong' : 'body'}>
          {title}
        </Text>
        {detail ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
        {children}
      </View>
      {onPress && !done ? <Icon name="chevron-right" color="textMuted" /> : null}
    </>
  );
  const a11y = `${title}${detail ? `, ${detail}` : ''}${done ? ', done' : ''}`;
  if (!onPress || done) {
    return (
      <View style={styles.step} accessible accessibilityLabel={a11y}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={32} color="textMuted" />
      <Text variant="heading" align="center">
        {title}
      </Text>
      {body ? (
        <Text tone="secondary" align="center">
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={[styles.divider, { backgroundColor: colors.border }]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  flex: { flex: 1 },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginBottom: -spacing.xs,
  },
  stat: { flex: 1, gap: spacing.xs },
  iconBox: { width: 24, alignItems: 'center' },
  rowText: { gap: 2 },
  rowSquares: { paddingTop: spacing.xs },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    minHeight: TOUCH_TARGET,
    paddingVertical: spacing.sm,
  },
  stepBox: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { gap: 2 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET + 4,
    paddingVertical: spacing.md,
  },
  pressed: { opacity: 0.7 },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  divider: { height: StyleSheet.hairlineWidth },
});
