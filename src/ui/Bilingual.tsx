import { View } from 'react-native';

import type { ContentLanguage, LocalizedText } from '@/domain/content/schema';

import { Text, type TextProps } from './Text';

interface BilingualProps extends Omit<TextProps, 'children' | 'lang'> {
  text: LocalizedText | null | undefined;
  mode: ContentLanguage;
}

/**
 * Content text in English, Telugu, or both together (as the TG LAWCET paper prints it).
 * Falls back to English when Telugu is missing.
 */
export function Bilingual({ text, mode, ...rest }: BilingualProps) {
  if (!text) return null;
  if (mode === 'both' && text.te) {
    return (
      <View style={{ gap: 2 }}>
        <Text {...rest}>{text.en}</Text>
        <Text {...rest} lang="te">
          {text.te}
        </Text>
      </View>
    );
  }
  const telugu = mode === 'te' && Boolean(text.te);
  return (
    <Text {...rest} lang={telugu ? 'te' : 'en'}>
      {telugu ? text.te : text.en}
    </Text>
  );
}
