import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import type { Language } from '@/domain/content/schema';

import {
  fonts,
  TELUGU_LINE_HEIGHT_FACTOR,
  typography,
  useTheme,
  type Palette,
  type TypographyVariant,
} from './theme';

export type Tone =
  | 'default'
  | 'secondary'
  | 'muted'
  | 'accent'
  | 'success'
  | 'danger'
  | 'warning'
  | 'marked'
  | 'onAccent'
  | 'onAction';

export const toneColor = (c: Palette, tone: Tone) =>
  ({
    default: c.text,
    secondary: c.textSecondary,
    muted: c.textMuted,
    accent: c.accent,
    success: c.success,
    danger: c.danger,
    warning: c.warning,
    marked: c.marked,
    onAccent: c.onAccent,
    onAction: c.onAction,
  })[tone];

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: Tone;
  /** Set for content text so Telugu gets the bundled font and taller lines. */
  lang?: Language;
  align?: TextStyle['textAlign'];
  /** Figures that sit in columns or change: counts, scores, times. */
  tabular?: boolean;
}

export function Text({
  variant = 'body',
  tone = 'default',
  lang,
  align,
  tabular,
  style,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  const base: TextStyle & { lineHeight: number } = typography[variant];
  const telugu = lang === 'te';
  // The serif has no Telugu glyphs; Telugu headlines use the bundled semibold instead.
  const strong = base.fontFamily === fonts.serif || base.fontWeight === '500' || base.fontWeight === '600';
  return (
    <RNText
      maxFontSizeMultiplier={1.4}
      style={[
        base,
        { color: toneColor(colors, tone), textAlign: align },
        tabular && { fontVariant: ['tabular-nums'] },
        telugu && {
          fontFamily: strong ? fonts.teluguBold : fonts.telugu,
          fontWeight: 'normal',
          lineHeight: Math.round(base.lineHeight * TELUGU_LINE_HEIGHT_FACTOR),
        },
        style,
      ]}
      {...rest}
    />
  );
}
