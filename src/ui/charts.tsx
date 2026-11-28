/**
 * Lightweight charts built on react-native-svg and plain views, to stay fast on
 * low-end phones. Every chart has a text alternative for screen readers.
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { ProgressBar } from './ProgressBar';
import { Text } from './Text';
import { spacing, useTheme, type Palette } from './theme';

export const pct = (v: number) => `${Math.round(v * 100)}%`;

interface BarRowProps {
  label: string;
  value: number;
  detail?: string;
  color?: keyof Palette;
}

/** Labelled horizontal bar (0..1). */
export function BarRow({ label, value, detail, color = 'primary' }: BarRowProps) {
  return (
    <View
      style={styles.barRow}
      accessible
      accessibilityLabel={`${label}: ${pct(value)}${detail ? `, ${detail}` : ''}`}>
      <View style={styles.barLabel}>
        <Text variant="label" style={styles.flex} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="label" tone="muted">
          {pct(value)}
          {detail ? ` · ${detail}` : ''}
        </Text>
      </View>
      <ProgressBar value={value} color={color} />
    </View>
  );
}

/** Colour for an accuracy value: red below 50%, amber below 70%, green above. */
export function accuracyColor(accuracy: number): keyof Palette {
  if (accuracy < 0.5) return 'danger';
  if (accuracy < 0.7) return 'accent';
  return 'success';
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
  height = 140,
  width = 320,
  accessibilityLabel,
}: LineChartProps) {
  const { colors } = useTheme();
  const pad = 12;
  const n = values.length;
  const x = (i: number) => (n <= 1 ? width / 2 : pad + (i * (width - pad * 2)) / (n - 1));
  const y = (v: number) => pad + (1 - Math.max(0, Math.min(1, v))) * (height - pad * 2);
  const points = (vs: readonly number[]) => vs.map((v, i) => `${x(i)},${y(v)}`).join(' ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((g) => (
          <Line
            key={g}
            x1={pad}
            x2={width - pad}
            y1={y(g)}
            y2={y(g)}
            stroke={colors.border}
            strokeWidth={1}
          />
        ))}
        {secondary && secondary.length > 1 ? (
          <Polyline
            points={points(secondary)}
            fill="none"
            stroke={colors.accent}
            strokeWidth={2}
            strokeDasharray="5,4"
          />
        ) : null}
        {n > 1 ? (
          <Polyline points={points(values)} fill="none" stroke={colors.primary} strokeWidth={2.5} />
        ) : null}
        {values.map((v, i) => (
          <Circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={colors.primary} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  barRow: { gap: spacing.xs },
  barLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
