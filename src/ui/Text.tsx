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

export type Tone = 'default' | 'muted' | 'primary' | 'accent' | 'success' | 'danger' | 'onPrimary';

const toneColor = (c: Palette, tone: Tone) =>
  ({
    default: c.text,
    muted: c.textMuted,
    primary: c.primary,
    accent: c.accent,
    success: c.success,
    danger: c.danger,
    onPrimary: c.onPrimary,
  })[tone];

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: Tone;
  /** Set for content text so Telugu gets the bundled font and taller lines. */
  lang?: Language;
  align?: TextStyle['textAlign'];
}

export function Text({ variant = 'body', tone = 'default', lang, align, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  const base = typography[variant];
  const telugu = lang === 'te';
  const bold = base.fontWeight === '600' || base.fontWeight === '700';
  return (
    <RNText
      maxFontSizeMultiplier={1.4}
      style={[
        base,
        { color: toneColor(colors, tone), textAlign: align },
        telugu && {
          fontFamily: bold ? fonts.teluguBold : fonts.telugu,
          fontWeight: 'normal',
          lineHeight: Math.round(base.lineHeight * TELUGU_LINE_HEIGHT_FACTOR),
        },
        style,
      ]}
      {...rest}
    />
  );
}
