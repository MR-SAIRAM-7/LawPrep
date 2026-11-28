/** Building blocks of the test screen. */
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  LIST_I_LABELS,
  LIST_II_LABELS,
  type ContentLanguage,
  type MatchLists,
  type Option,
  type Passage,
} from '@/domain/content/schema';
import { PALETTE_STATES, paletteState, type PaletteState } from '@/domain/exam/palette';
import { formatClock, remainingMs } from '@/domain/exam/timer';
import { t } from '@/i18n';
import {
  Bilingual,
  Button,
  Icon,
  Row,
  Text,
  radius,
  spacing,
  TOUCH_TARGET,
  useTheme,
  type Palette,
} from '@/ui';

import type { DraftResponse } from './useTestSession';

// ── Options ──

export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dimmed';

export function OptionButton({
  option,
  label,
  state,
  mode,
  onPress,
  disabled,
}: {
  option: Option;
  /** Shown in the badge, e.g. "3" for TG LAWCET. */
  label: string;
  state: OptionState;
  mode: ContentLanguage;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const look = {
    idle: { bg: colors.surface, border: colors.border, badge: colors.surfaceAlt, fg: 'default' as const },
    selected: {
      bg: colors.primarySoft,
      border: colors.primary,
      badge: colors.primary,
      fg: 'default' as const,
    },
    correct: {
      bg: colors.successSoft,
      border: colors.success,
      badge: colors.success,
      fg: 'default' as const,
    },
    wrong: { bg: colors.dangerSoft, border: colors.danger, badge: colors.danger, fg: 'default' as const },
    dimmed: { bg: colors.surface, border: colors.border, badge: colors.surfaceAlt, fg: 'muted' as const },
  }[state];
  const badgeText = state === 'idle' || state === 'dimmed' ? 'default' : 'onPrimary';
  const icon = state === 'correct' ? 'check' : state === 'wrong' ? 'close' : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected: state === 'selected', disabled }}
      accessibilityLabel={`Option ${label}: ${option.text.en}`}
      style={[styles.option, { backgroundColor: look.bg, borderColor: look.border }]}>
      <View style={[styles.optionKey, { backgroundColor: look.badge }]}>
        {icon ? (
          <Icon name={icon} size={18} color="onPrimary" />
        ) : (
          <Text variant="label" tone={badgeText}>
            {label}
          </Text>
        )}
      </View>
      <View style={styles.flex}>
        <Bilingual text={option.text} mode={mode} tone={look.fg} />
      </View>
    </Pressable>
  );
}

// ── Passage and matching lists ──

/** A legal comprehension passage, collapsible so the question stays in view on small phones. */
export function PassageBlock({ passage, mode }: { passage: Passage; mode: ContentLanguage }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(true);
  return (
    <View style={[styles.passage, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.passageHead}>
        <Icon name="text-box-outline" size={18} color="primary" />
        <Text variant="label" tone="primary" style={styles.flex}>
          {t('test.passage')}
          {passage.title ? ` · ${passage.title}` : ''}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="textMuted" />
      </Pressable>
      {open ? <Bilingual text={passage.text} mode={mode} /> : null}
    </View>
  );
}

/** List I (a, b, c…) and List II (i, ii, iii…) for matching-items questions. */
export function MatchTable({ match, mode }: { match: MatchLists; mode: ContentLanguage }) {
  const { colors } = useTheme();
  const column = (title: string, items: MatchLists['left'], labels: readonly string[]) => (
    <View style={styles.matchColumn}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      {items.map((item, i) => (
        <Row key={i} gap={6}>
          <Text variant="label" style={styles.matchLabel}>
            {labels[i]})
          </Text>
          <View style={styles.flex}>
            <Bilingual text={item} mode={mode} variant="body" />
          </View>
        </Row>
      ))}
    </View>
  );
  return (
    <View style={[styles.match, { borderColor: colors.border }]}>
      {column(t('test.listI'), match.left, LIST_I_LABELS)}
      <View style={[styles.matchDivider, { backgroundColor: colors.border }]} />
      {column(t('test.listII'), match.right, LIST_II_LABELS)}
    </View>
  );
}

// ── Timer ──

export function TimerText({
  deadlineAt,
  durationMs,
  onExpire,
}: {
  deadlineAt: number;
  durationMs: number;
  onExpire: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const left = remainingMs({ deadlineAt, durationMs, now });

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left === 0) onExpire();
  }, [left, onExpire]);

  const low = left < 5 * 60_000;
  return (
    <Row gap={4}>
      <Icon name="timer-outline" size={18} color={low ? 'danger' : 'textMuted'} />
      <Text
        variant="bodyStrong"
        tone={low ? 'danger' : 'default'}
        accessibilityLabel={`Time left ${formatClock(left)}`}
        style={styles.mono}>
        {formatClock(left)}
      </Text>
    </Row>
  );
}

// ── Palette ──

export function paletteColors(c: Palette): Record<PaletteState, { bg: string; fg: 'default' | 'onPrimary' }> {
  return {
    NOT_VISITED: { bg: c.surfaceAlt, fg: 'default' },
    NOT_ANSWERED: { bg: c.danger, fg: 'onPrimary' },
    ANSWERED: { bg: c.success, fg: 'onPrimary' },
    MARKED: { bg: c.marked, fg: 'onPrimary' },
    ANSWERED_AND_MARKED: { bg: c.marked, fg: 'onPrimary' },
  };
}

export function PaletteSheet({
  visible,
  onClose,
  questionIds,
  responses,
  current,
  onJump,
}: {
  visible: boolean;
  onClose: () => void;
  questionIds: readonly string[];
  responses: Record<string, DraftResponse>;
  current: number;
  onJump: (index: number) => void;
}) {
  const { colors } = useTheme();
  const map = paletteColors(colors);
  const states = questionIds.map((id) => paletteState(responses[id]));
  const counts = Object.fromEntries(PALETTE_STATES.map((s) => [s, states.filter((x) => x === s).length]));

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
        <Row>
          <Text variant="heading" style={styles.flex}>
            {t('test.palette')}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
            <Icon name="close" />
          </Pressable>
        </Row>
        <View style={styles.legend}>
          {PALETTE_STATES.map((s) => (
            <Row key={s} gap={6}>
              <View style={[styles.legendDot, { backgroundColor: map[s].bg }]} />
              <Text variant="caption">
                {t(`palette.${s}`)} ({counts[s]})
              </Text>
            </Row>
          ))}
        </View>
        <ScrollView contentContainerStyle={styles.grid}>
          {questionIds.map((id, i) => {
            const s = states[i];
            return (
              <Pressable
                key={id}
                onPress={() => {
                  onJump(i);
                  onClose();
                }}
                accessibilityLabel={`Question ${i + 1}, ${t(`palette.${s}`)}`}
                style={[
                  styles.cell,
                  { backgroundColor: map[s].bg },
                  i === current && { borderColor: colors.primary, borderWidth: 2 },
                ]}>
                <Text variant="label" tone={map[s].fg}>
                  {i + 1}
                </Text>
                {s === 'ANSWERED_AND_MARKED' ? (
                  <View style={[styles.answeredDot, { backgroundColor: colors.success }]} />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

// ── Dialog ──

export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body: string[];
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.center, { backgroundColor: colors.overlay }]}>
        <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
          <Text variant="title">{title}</Text>
          {body.map((line) => (
            <Text key={line} tone="muted">
              {line}
            </Text>
          ))}
          <Row gap={spacing.sm}>
            <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} style={styles.flex} />
            <Button label={confirmLabel} onPress={onConfirm} style={styles.flex} />
          </Row>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mono: { fontVariant: ['tabular-nums'] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET + 8,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  optionKey: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  passage: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  passageHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  match: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  matchColumn: { flex: 1, gap: spacing.sm },
  matchLabel: { minWidth: 26 },
  matchDivider: { width: StyleSheet.hairlineWidth },
  backdrop: { flex: 1 },
  sheet: {
    maxHeight: '75%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  legendDot: { width: 14, height: 14, borderRadius: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingBottom: spacing.xl },
  cell: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  answeredDot: { position: 'absolute', right: 4, top: 4, width: 8, height: 8, borderRadius: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  dialog: { width: '100%', maxWidth: 420, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
});
