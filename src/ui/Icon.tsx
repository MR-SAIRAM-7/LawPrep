import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import { useTheme, type Palette } from './theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Inline icons are 18; top-bar actions are 22. Outline glyphs only, in a text-role colour. */
export const ICON_SIZE = { inline: 18, action: 22 } as const;

interface IconProps {
  name: IconName;
  size?: number;
  color?: keyof Palette;
}

export function Icon({ name, size = ICON_SIZE.inline, color = 'textSecondary' }: IconProps) {
  const { colors } = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={colors[color]} />;
}
