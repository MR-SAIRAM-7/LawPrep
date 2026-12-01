import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { radius, spacing, useTheme, type Palette } from './theme';

type Tone = 'default' | 'raised' | 'success' | 'danger';

interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** `raised` is a quiet panel without a border; `success`/`danger` only for answer feedback. */
  tone?: Tone;
  /** A list of rows: no inner gap, hairlines between rows. */
  list?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

const toneBg = (c: Palette, tone: Tone) =>
  ({ default: c.surface, raised: c.surfaceAlt, success: c.successSoft, danger: c.dangerSoft })[tone];

export function Card({ children, onPress, tone = 'default', list, style, accessibilityLabel }: CardProps) {
  const { colors } = useTheme();
  const base = [
    styles.card,
    list && styles.list,
    {
      backgroundColor: toneBg(colors, tone),
      borderColor: tone === 'default' ? colors.border : 'transparent',
    },
    style,
  ];
  const content = list ? withDividers(children, colors.border) : children;
  if (!onPress) return <View style={base}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [base, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

function withDividers(children: ReactNode, color: string) {
  const rows = Children.toArray(children).filter(isValidElement);
  return rows.map((row, i) => (
    <Fragment key={row.key ?? i}>
      {i > 0 ? <View style={[styles.divider, { backgroundColor: color }]} /> : null}
      {row}
    </Fragment>
  ));
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
    overflow: 'hidden',
  },
  list: { paddingVertical: spacing.xs, gap: 0 },
  divider: { height: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.88 },
});
