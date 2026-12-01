import {
  NotoSansTelugu_400Regular,
  NotoSansTelugu_600SemiBold,
  useFonts,
} from '@expo-google-fonts/noto-sans-telugu';
// One weight from its own entry point, so the other sixteen are not bundled.
import { SourceSerif4_500Medium } from '@expo-google-fonts/source-serif-4/500Medium';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet } from 'react-native';

import { db, whenDatabaseReady } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { notificationService } from '@/services/notificationService';
import { registerBackgroundSync } from '@/services/backgroundSync';
import { importBundledSeed } from '@/services/seedService';
import { refreshTaxonomy } from '@/services/taxonomyService';
import { syncService } from '@/services/syncService';
import { getSettings, useSettings } from '@/stores/settings';
import { applyNativeAppearance, applyRootBackground, Button, spacing, Text, useTheme } from '@/ui';

SplashScreen.preventAutoHideAsync();
// Before the first frame, so native UI never shows the other theme.
applyNativeAppearance(getSettings().appearance);

/**
 * Last line of defence for a crash while rendering: instead of a blank screen (or a stuck
 * splash), show what happened and offer a retry. Saved progress lives in SQLite and is
 * untouched. Rendered outside the navigation theme, so it only uses the base UI kit.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const theme = useTheme();
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.bg }}
      contentContainerStyle={styles.error}
      accessibilityRole="alert">
      <Text variant="title">Something went wrong</Text>
      <Text tone="secondary">{error.message}</Text>
      <Text tone="secondary">Your saved progress has not been deleted.</Text>
      <Button label="Try again" icon="refresh" onPress={() => void retry()} />
    </ScrollView>
  );
}

function backgroundSync() {
  syncService
    .sync()
    .then((r) => notificationService.notifyNewSets(r.newSets))
    .catch(() => undefined);
}

function refreshPushToken() {
  if (!getSettings().pushEnabled) return;
  void notificationService.refreshPush().then((token) => {
    if (token && token !== getSettings().pushToken) getSettings().update({ pushToken: token });
  });
}

/** Waits for the database (immediate on Android; the web preview opens it asynchronously). */
export default function RootLayout() {
  const [dbReady, setDbReady] = useState(Platform.OS !== 'web');
  useEffect(() => {
    if (!dbReady) void whenDatabaseReady.then(() => setDbReady(true));
  }, [dbReady]);
  return dbReady ? <AppRoot /> : null;
}

function AppRoot() {
  const theme = useTheme();
  const appearance = useSettings((s) => s.appearance);
  const migration = useMigrations(db, migrations);
  const [fontsLoaded, fontError] = useFonts({
    NotoSansTelugu_400Regular,
    NotoSansTelugu_600SemiBold,
    SourceSerif4_500Medium,
  });

  useEffect(() => applyNativeAppearance(appearance), [appearance]);
  useEffect(() => applyRootBackground(theme.colors.bg), [theme.colors.bg]);
  const [seeded, setSeeded] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  // 1. Migrations → 2. bundled seed → 3. background sync.
  useEffect(() => {
    if (!migration.success) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        refreshTaxonomy();
        importBundledSeed();
        refreshTaxonomy();
      })
      .then(() => {
        if (cancelled) return;
        setSeeded(true);
        backgroundSync();
        void registerBackgroundSync();
        refreshPushToken();
      })
      .catch((e: unknown) => {
        if (!cancelled) setBootError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [migration.success]);

  // A "new content" push from the backend: fetch it now, whether the app is open or the
  // notification was tapped.
  useEffect(() => {
    if (!seeded) return;
    const isNewContent = (data: unknown) => (data as { type?: string } | null)?.type === 'new-content';
    const received = Notifications.addNotificationReceivedListener((n) => {
      if (isNewContent(n.request.content.data)) void syncService.sync({ force: true });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener((r) => {
      if (isNewContent(r.notification.request.content.data)) void syncService.sync({ force: true });
    });
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [seeded]);

  // Sync again when the app returns to the foreground (rate-limited inside the service).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && seeded) backgroundSync();
    });
    return () => sub.remove();
  }, [seeded]);

  const ready = seeded && (fontsLoaded || Boolean(fontError));
  const failure = migration.error?.message ?? bootError;

  useEffect(() => {
    if (ready || failure) SplashScreen.hideAsync();
  }, [ready, failure]);

  const navTheme = useMemo(() => {
    const base = theme.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.accent,
        background: theme.colors.bg,
        card: theme.colors.bg,
        text: theme.colors.text,
        border: theme.colors.border,
      },
    };
  }, [theme]);

  if (failure) {
    return (
      <ScrollView style={{ backgroundColor: theme.colors.bg }} contentContainerStyle={styles.error}>
        <Text variant="title">Something went wrong while starting</Text>
        <Text tone="secondary">{failure}</Text>
        <Text tone="secondary">Your saved progress has not been deleted. Please report this error.</Text>
      </ScrollView>
    );
  }
  if (!ready) return null;

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: theme.colors.bg },
          headerStyle: { backgroundColor: theme.colors.bg },
          headerTitleStyle: { fontWeight: '500', fontSize: 17 },
          headerShadowVisible: false,
          headerTintColor: theme.colors.text,
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="test/[attemptId]" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  error: { padding: spacing.xl, paddingTop: 80, gap: spacing.md },
});
