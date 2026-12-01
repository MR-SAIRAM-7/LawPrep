/**
 * Lightweight charts built on react-native-svg and plain views, to stay fast on
 * low-end phones. Every chart has a text alternative for screen readers.
 * One colour leads each chart: the ink accent for the data, red only where something is weak.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';
import { Text } from './Text';
import { spacing, useTheme, type Palette } from './theme';

export const pct = (v: number) => `${Math.round(v * 100)}%`;

interface BarRowProps {
  label: string;
  value: number;
  detail?: string;
  color?: keyof Palette;
  /** Opens what the bar is about, e.g. the topic. */
  onPress?: () => void;
}

/** Labelled horizontal bar (0..1). */
export function BarRow({ label, value, detail, color = 'accent', onPress }: BarRowProps) {
  const a11y = `${label}: ${pct(value)}${detail ? `, ${detail}` : ''}`;
  const body = (
    <>
      <View style={styles.barLabel}>
        <Text style={styles.flex} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="label" tone="secondary" tabular>
          {pct(value)}
        </Text>
        {detail ? (
          <Text variant="caption" tone="muted" tabular style={styles.detail}>
            {detail}
          </Text>
        ) : null}
        {onPress ? <Icon name="chevron-right" color="textMuted" /> : null}
      </View>
      <ProgressBar value={value} color={color} />
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.barRow} accessible accessibilityLabel={a11y}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.barRow, styles.pressable, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** Weak areas (below 50%) are flagged in red; everything else is the plain ink bar. */
export function accuracyColor(accuracy: number): keyof Palette {
  return accuracy < 0.5 ? 'danger' : 'accent';
}

interface LineChartProps {
  /** Values 0..1 in time order. */
  values: readonly number[];
  /** Optional second series (e.g. moving average). */
  secondary?: readonly number[];
  height?: number;
  width?: number;
  accessibilityLabel: string;
}

export function LineChart({
  values,
  secondary,
  height = 160,
  width = 320,
  accessibilityLabel,
}: LineChartProps) {
  const { colors } = useTheme();
  const padY = 12;
  const left = 36;
  const right = 8;
  const n = values.length;
  const x = (i: number) =>
    n <= 1 ? (left + width - right) / 2 : left + (i * (width - left - right)) / (n - 1);
  const y = (v: number) => padY + (1 - Math.max(0, Math.min(1, v))) * (height - padY * 2);
  const points = (vs: readonly number[]) => vs.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const last = n - 1;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((g) => (
          <Line
            key={g}
            x1={left}
            x2={width - right}
            y1={y(g)}
            y2={y(g)}
            stroke={colors.border}
            strokeWidth={1}
          />
        ))}
        {[0, 0.5, 1].map((g) => (
          <SvgText
            key={`l${g}`}
            x={left - 8}
            y={y(g) + 4}
            fontSize={11}
            fill={colors.textMuted}
            textAnchor="end">
            {pct(g)}
          </SvgText>
        ))}
        {secondary && secondary.length > 1 ? (
          <Polyline
            points={points(secondary)}
            fill="none"
            stroke={colors.neutral}
            strokeWidth={1.5}
            strokeDasharray="4,4"
          />
        ) : null}
        {n > 1 ? (
          <Polyline
            points={points(values)}
            fill="none"
            stroke={colors.accent}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
        {values.map((v, i) => (
          <Circle
            key={i}
            cx={x(i)}
            cy={y(v)}
            r={i === last ? 4.5 : 3}
            fill={colors.accent}
            stroke={colors.surface}
            strokeWidth={i === last ? 2 : 0}
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  barRow: { gap: spacing.sm },
  pressable: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  barLabel: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  flex: { flex: 1 },
  detail: { minWidth: 40, textAlign: 'right' },
});
