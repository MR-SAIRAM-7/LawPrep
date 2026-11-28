import { StyleSheet, View } from 'react-native';

import { radius, useTheme, type Palette } from './theme';

interface ProgressBarProps {
  /** 0..1 */
  value: number;
  color?: keyof Palette;
  height?: number;
  accessibilityLabel?: string;
}

export function ProgressBar({ value, color = 'primary', height = 8, accessibilityLabel }: ProgressBarProps) {
  const { colors } = useTheme();
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={[styles.track, { height, backgroundColor: colors.surfaceAlt }]}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: colors[color] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.pill, overflow: 'hidden', width: '100%' },
  fill: { height: '100%', borderRadius: radius.pill },
});
