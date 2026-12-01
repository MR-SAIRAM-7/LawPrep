/**
 * Applies the Settings appearance choice to native UI too (switches, alerts, keyboard, the tab
 * bar), not only to our own components, and keeps the root background in step so screen
 * transitions never flash the other theme. The web preview has no override and uses the
 * choice through `useTheme()` alone.
 */
import * as SystemUI from 'expo-system-ui';
import { Appearance, Platform } from 'react-native';

import type { AppearancePreference } from '@/stores/settings';

export function applyNativeAppearance(preference: AppearancePreference) {
  if (Platform.OS === 'web') return;
  Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
}

export function applyRootBackground(color: string) {
  void SystemUI.setBackgroundColorAsync(color).catch(() => undefined);
}
