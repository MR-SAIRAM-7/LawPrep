/**
 * The answer-sheet square: the small rounded square of the CBT question palette. Anything the
 * app counts one by one (today's questions, streak days, option keys, palette cells) is drawn
 * with it, so progress reads the same way everywhere.
 */
import { StyleSheet, View } from 'react-native';

import { ProgressBar } from './ProgressBar';
import { radius, useTheme, type Palette } from './theme';

/** Beyond this many, single squares get too thin to read and a bar is clearer. */
const MAX_TICKS = 30;

/** One square per item; the first `done` are filled. */
export function SquareRow({
  total,
  done,
  color = 'accent',
  accessibilityLabel,
}: {
  total: number;
  done: number;
  color?: keyof Palette;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  if (total <= 0) return null;
  if (total > MAX_TICKS) {
    return <ProgressBar value={done / total} color={color} accessibilityLabel={accessibilityLabel} />;
  }
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: total, now: Math.min(done, total) }}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={[styles.tick, { backgroundColor: i < done ? colors[color] : colors.surfaceAlt }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  tick: { flex: 1, height: 12, borderRadius: radius.xs - 1 },
});
