/**
 * The answer-sheet square: the small rounded square of the CBT question palette. Anything the
 * app counts one by one (today's questions, streak days, cards in a topic, the questions of a
 * test, option keys, palette cells) is drawn with it, so progress reads the same way everywhere.
 */
import { StyleSheet, View } from 'react-native';

import { ProgressBar } from './ProgressBar';
import { radius, useTheme, type Palette } from './theme';

/** Beyond this many, single squares get too thin to read and a bar is clearer. */
const MAX_TICKS = 30;

/**
 * `filled` uses the row's colour; `right`/`wrong` only ever mean an answer was right or wrong;
 * `current` is the outlined square of the question or card on screen.
 */
export type SquareState = 'empty' | 'filled' | 'right' | 'wrong' | 'marked' | 'current';

interface SquareRowProps {
  /** One square per item; the first `done` are filled. Ignored when `states` is given. */
  total?: number;
  done?: number;
  /** One state per square, for rows that mix right, wrong and the current item. */
  states?: readonly SquareState[];
  color?: keyof Palette;
  /** Colour of empty squares; on the page background use `borderStrong` so they still show. */
  emptyColor?: keyof Palette;
  /** Fixed square size, left-aligned (inside list rows). Without it the squares share the width. */
  size?: number;
  height?: number;
  accessibilityLabel?: string;
}

export function SquareRow({
  total = 0,
  done = 0,
  states,
  color = 'accent',
  emptyColor = 'surfaceAlt',
  size,
  height = 12,
  accessibilityLabel,
}: SquareRowProps) {
  const { colors } = useTheme();
  const cells: readonly SquareState[] =
    states ?? Array.from({ length: total }, (_, i) => (i < done ? 'filled' : 'empty'));
  const count = cells.length;
  if (count <= 0) return null;
  const filled = cells.filter((s) => s !== 'empty' && s !== 'current').length;

  if (count > MAX_TICKS) {
    return (
      <ProgressBar
        value={filled / count}
        color={color}
        height={size ? 4 : 6}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  const fill = (s: SquareState) =>
    ({
      empty: colors[emptyColor],
      current: 'transparent',
      filled: colors[color],
      right: colors.success,
      wrong: colors.danger,
      marked: colors.marked,
    })[s];

  return (
    <View
      style={[styles.row, size ? { gap: Math.max(2, Math.round(size / 3)) } : null]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: count, now: filled }}>
      {cells.map((s, i) => (
        <View
          key={i}
          style={[
            size ? { width: size, height: size } : { flex: 1, height },
            styles.tick,
            { backgroundColor: fill(s) },
            s === 'current' && { borderWidth: 1.5, borderColor: colors[color] },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  tick: { borderRadius: radius.xs - 1 },
});
