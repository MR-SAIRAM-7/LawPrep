import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { radius, spacing, useTheme, type Palette } from './theme';

interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  tone?: 'default' | 'primary' | 'accent' | 'success' | 'danger';
  style?: ViewStyle;
  accessibilityLabel?: string;
}

const toneBg = (c: Palette, tone: CardProps['tone']) =>
  ({
    default: c.surface,
    primary: c.primarySoft,
    accent: c.accentSoft,
    success: c.successSoft,
    danger: c.dangerSoft,
  })[tone ?? 'default'];

export function Card({ children, onPress, tone = 'default', style, accessibilityLabel }: CardProps) {
  const { colors } = useTheme();
  const base = [
    styles.card,
    {
      backgroundColor: toneBg(colors, tone),
      borderColor: tone === 'default' ? colors.border : 'transparent',
    },
    style,
  ];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [base, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
});
