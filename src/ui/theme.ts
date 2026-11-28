/**
 * Design tokens. Screens use these through `useTheme()`; never hard-code colours.
 * Palette: calm indigo for trust and focus, a saffron accent for progress moments.
 */
import { useColorScheme } from 'react-native';

const light = {
  bg: '#F5F6FA',
  surface: '#FFFFFF',
  surfaceAlt: '#EDF0F7',
  border: '#DCE1EC',
  text: '#121829',
  textMuted: '#586178',
  primary: '#2B3F9E',
  onPrimary: '#FFFFFF',
  primarySoft: '#E4E8F9',
  accent: '#B86E0A',
  accentSoft: '#FBEEDA',
  success: '#1D7F53',
  successSoft: '#DCF2E6',
  danger: '#BE3A34',
  dangerSoft: '#FBE2E0',
  marked: '#6B47C2',
  markedSoft: '#ECE5FB',
  neutral: '#C7CDDB',
  overlay: 'rgba(10, 14, 28, 0.45)',
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#0D111E',
  surface: '#161B2C',
  surfaceAlt: '#1F2539',
  border: '#2B324B',
  text: '#ECEFF8',
  textMuted: '#A0A8BE',
  primary: '#93A5FF',
  onPrimary: '#0D111E',
  primarySoft: '#232B52',
  accent: '#F0A945',
  accentSoft: '#3A2B13',
  success: '#52C48E',
  successSoft: '#13301F',
  danger: '#F27E76',
  dangerSoft: '#3A1919',
  marked: '#B59EFF',
  markedSoft: '#2B2350',
  neutral: '#3A4260',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const fonts = {
  /** System font for Latin text keeps the APK small. */
  latin: undefined as string | undefined,
  telugu: 'NotoSansTelugu_400Regular',
  teluguBold: 'NotoSansTelugu_600SemiBold',
};

export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
} as const;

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

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
