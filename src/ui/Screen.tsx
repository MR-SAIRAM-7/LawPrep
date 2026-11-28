import type { ReactNode } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { Text } from './Text';
import { spacing, useTheme } from './theme';

interface ScreenProps {
  children: ReactNode;
  /** Large title shown at the top (tab screens). Stack screens use the native header. */
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  onRefresh?: () => void;
  refreshing?: boolean;
  contentStyle?: ViewStyle;
  footer?: ReactNode;
}

export function Screen({
  children,
  title,
  subtitle,
  right,
  scroll = true,
  edges = ['top'],
  onRefresh,
  refreshing = false,
  contentStyle,
  footer,
}: ScreenProps) {
  const { colors } = useTheme();
  const header = title ? (
    <View style={[styles.header, Platform.OS === 'web' && styles.webTabsClearance]}>
      <View style={styles.headerText}>
        <Text variant="display" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text tone="muted">{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  ) : null;

  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: colors.bg }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
          }>
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>
          {header}
          {children}
        </View>
      )}
      {footer}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  headerText: { flex: 1, gap: spacing.xs },
  // Tab screens only: the web preview's tab bar floats over the top of the page.
  webTabsClearance: { paddingTop: 56 },
});
