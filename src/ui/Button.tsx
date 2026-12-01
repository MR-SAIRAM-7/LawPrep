import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Text, type Tone } from './Text';
import { radius, spacing, TOUCH_TARGET, useTheme, type Palette } from './theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  /** Square icon button; the label is still read out by screen readers. */
  iconOnly?: boolean;
  /** Icon after the label, for forward actions like Next. */
  iconEnd?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
}

const LOOK: Record<
  Variant,
  { bg: keyof Palette | null; border: keyof Palette | null; tone: Tone; icon: keyof Palette }
> = {
  primary: { bg: 'action', border: null, tone: 'onAction', icon: 'onAction' },
  secondary: { bg: 'surface', border: 'borderStrong', tone: 'default', icon: 'text' },
  ghost: { bg: null, border: null, tone: 'accent', icon: 'accent' },
  danger: { bg: 'dangerSoft', border: null, tone: 'danger', icon: 'danger' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  compact,
  iconOnly,
  iconEnd,
  style,
  accessibilityHint,
}: ButtonProps) {
  const { colors } = useTheme();
  const look = LOOK[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        iconOnly && icon && styles.iconOnly,
        {
          backgroundColor: look.bg ? colors[look.bg] : 'transparent',
          borderColor: look.border ? colors[look.border] : 'transparent',
        },
        pressed && styles.pressed,
        inactive && styles.disabled,
        style,
      ]}>
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={colors[look.icon]} />
        ) : icon && !iconEnd ? (
          <Icon name={icon} color={look.icon} />
        ) : null}
        {iconOnly && icon ? null : (
          <Text variant="bodyStrong" tone={look.tone} numberOfLines={1} style={styles.label}>
            {label}
          </Text>
        )}
        {icon && iconEnd && !loading ? <Icon name={icon} color={look.icon} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH_TARGET,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: 40, paddingHorizontal: spacing.md },
  iconOnly: { width: 40, paddingHorizontal: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: '100%' },
  label: { flexShrink: 1 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
});
