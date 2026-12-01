import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { NativeTabs } from 'expo-router/native-tabs';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

import { t, type StringKey } from '@/i18n';
import { useTheme } from '@/ui';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const TABS: { name: string; label: StringKey; icon: IconName }[] = [
  { name: 'index', label: 'tab.home', icon: 'home-variant-outline' },
  { name: 'learn', label: 'tab.learn', icon: 'book-open-page-variant-outline' },
  { name: 'practice', label: 'tab.practice', icon: 'pencil-outline' },
  { name: 'mocks', label: 'tab.mocks', icon: 'timer-outline' },
  { name: 'progress', label: 'tab.progress', icon: 'chart-line-variant' },
];

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <NativeTabs
      backgroundColor={colors.surface}
      indicatorColor={colors.accentSoft}
      iconColor={{ default: colors.textMuted, selected: colors.accent }}
      labelStyle={{
        default: { color: colors.textMuted, fontWeight: '400' },
        selected: { color: colors.text, fontWeight: '500' },
      }}>
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{t(tab.label)}</NativeTabs.Trigger.Label>
          {/* Vector tab icons are rendered to images natively; the web preview shows labels only. */}
          {Platform.OS !== 'web' ? (
            <NativeTabs.Trigger.Icon
              src={<NativeTabs.Trigger.VectorIcon family={MaterialCommunityIcons} name={tab.icon} />}
            />
          ) : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
