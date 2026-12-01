/**
 * Design tokens. Screens use these through `useTheme()`; never hard-code colours.
 *
 * Direction: a law student's desk. Neutrals are graphite leaning very slightly toward paper,
 * one blue-black ink accent marks the action, the selection and the figure that matters,
 * and green/red only ever mean right and wrong.
 */
import { useColorScheme, type TextStyle } from 'react-native';

import { useSettings, type AppearancePreference } from '@/stores/settings';

const light = {
  bg: '#F7F7F5',
  surface: '#FFFFFF',
  /** Raised step: inputs, tracks, quiet panels. */
  surfaceAlt: '#F0EFEC',
  border: 'rgba(28, 27, 25, 0.09)',
  borderStrong: 'rgba(28, 27, 25, 0.16)',
  text: '#1C1B19',
  textSecondary: '#55524D',
  textMuted: '#726E67',
  /** Blue-black ink: selection, links, key figures. */
  accent: '#2C4391',
  onAccent: '#FFFFFF',
  accentSoft: '#E9ECF6',
  /** Primary button fill. */
  action: '#2C4391',
  onAction: '#FFFFFF',
  success: '#1E7A4C',
  successSoft: '#E7F2EB',
  danger: '#B83A32',
  dangerSoft: '#F8EAE8',
  warning: '#94590E',
  /** Marked-for-review, as on the CBT question palette. */
  marked: '#6A4BB5',
  /** Neutral data, like bars that are not the point of the chart. */
  neutral: '#BDB9B2',
  overlay: 'rgba(20, 19, 17, 0.45)',
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#141413',
  surface: '#1C1B1A',
  surfaceAlt: '#262523',
  border: 'rgba(237, 235, 231, 0.09)',
  borderStrong: 'rgba(237, 235, 231, 0.16)',
  text: '#EDEBE7',
  textSecondary: '#ABA7A0',
  textMuted: '#8C8881',
  accent: '#9FB1F2',
  onAccent: '#141413',
  accentSoft: '#222838',
  // On dark the primary button is off-white paper with dark text; the ink stays for selection.
  action: '#EDEBE7',
  onAction: '#141413',
  success: '#5BBF8A',
  successSoft: '#16261D',
  danger: '#EE7B70',
  dangerSoft: '#2D1B19',
  warning: '#D9A35A',
  marked: '#B39BF0',
  neutral: '#4D4B47',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Durations (ms): a press answers at once, things that enter take a little longer. */
export const motion = { press: 90, enter: 220 } as const;
/** Tags and keys 6, controls 10, cards 12, sheets and dialogs 16. */
export const radius = { xs: 4, sm: 6, md: 10, lg: 12, xl: 16, pill: 999 } as const;

export const fonts = {
  /** System font for Latin interface text keeps the APK small. */
  latin: undefined as string | undefined,
  /** Large headlines and figures only, never labels or buttons. */
  serif: 'SourceSerif4_500Medium',
  telugu: 'NotoSansTelugu_400Regular',
  teluguBold: 'NotoSansTelugu_600SemiBold',
};

type Variant = TextStyle & { fontSize: number; lineHeight: number };

export const typography = {
  /** The countdown on Home and the score on Result. */
  figure: { fontSize: 44, lineHeight: 50, fontFamily: fonts.serif, fontVariant: ['tabular-nums'] },
  display: { fontSize: 30, lineHeight: 36, fontFamily: fonts.serif },
  title: { fontSize: 24, lineHeight: 30, fontFamily: fonts.serif },
  /** Serif reading text for the one passage a screen wants remembered. */
  quote: { fontSize: 19, lineHeight: 28, fontFamily: fonts.serif },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '500' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
} satisfies Record<string, Variant>;

export type TypographyVariant = keyof typeof typography;

/** Telugu glyphs need more vertical room. */
export const TELUGU_LINE_HEIGHT_FACTOR = 1.35;

/** Minimum touch target (dp). */
export const TOUCH_TARGET = 48;

export interface Theme {
  dark: boolean;
  colors: Palette;
  spacing: typeof spacing;
  radius: typeof radius;
}

const lightTheme: Theme = { dark: false, colors: light, spacing, radius };
const darkTheme: Theme = { dark: true, colors: dark, spacing, radius };

/** The scheme in use: the Settings choice, or the phone's when that is "System". */
export function resolveScheme(
  preference: AppearancePreference,
  system: string | null | undefined,
): 'light' | 'dark' {
  if (preference !== 'system') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

export function useTheme(): Theme {
  const preference = useSettings((s) => s.appearance);
  const system = useColorScheme();
  return resolveScheme(preference, system) === 'dark' ? darkTheme : lightTheme;
}
