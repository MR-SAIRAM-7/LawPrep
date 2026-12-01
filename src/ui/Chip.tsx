import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text, type Tone } from './Text';
import { radius, spacing, useTheme } from './theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}

export function Chip({ label, selected, onPress }: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          borderColor: selected ? colors.accent : colors.borderStrong,
        },
        pressed && styles.pressed,
      ]}>
      <Text variant="label" tone={selected ? 'accent' : 'secondary'}>
        {label}
      </Text>
    </Pressable>
  );
}

interface ChipGroupProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  scroll?: boolean;
}

export function ChipGroup<T extends string | number>({
  options,
  value,
  onChange,
  scroll,
}: ChipGroupProps<T>) {
  const chips = options.map((o) => (
    <Chip
      key={String(o.value)}
      label={o.label}
      selected={o.value === value}
      onPress={() => onChange(o.value)}
    />
  ));
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {chips}
      </ScrollView>
    );
  }
  return <View style={[styles.row, styles.wrap]}>{chips}</View>;
}

/** Small quiet tag for a state that needs to stand apart from the meta line (e.g. Marked). */
export function Pill({
  label,
  tone = 'muted',
}: {
  label: string;
  tone?: Extract<Tone, 'muted' | 'secondary' | 'accent' | 'success' | 'danger' | 'warning' | 'marked'>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { borderColor: colors.borderStrong }]}>
      <Text variant="caption" tone={tone}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
  row: { flexDirection: 'row', gap: spacing.sm },
  wrap: { flexWrap: 'wrap' },
  pill: {
    paddingHorizontal: spacing.sm - 2,
    paddingVertical: 2,
    borderRadius: radius.xs,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
});
