import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import { useTheme, type Palette } from './theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface IconProps {
  name: IconName;
  size?: number;
  color?: keyof Palette;
}

export function Icon({ name, size = 22, color = 'text' }: IconProps) {
  const { colors } = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={colors[color]} />;
}
