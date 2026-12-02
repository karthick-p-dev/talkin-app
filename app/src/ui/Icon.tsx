import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps } from 'react';
import { useTheme } from '../theme';

// One wrapper so the icon set can be swapped later without touching screens.
export type IconName = ComponentProps<typeof Ionicons>['name'];

interface Props {
  name: IconName;
  size?: number;
  color?: string;
}

export function Icon({ name, size = 22, color }: Props) {
  const { colors } = useTheme();
  return <Ionicons testID={`icon-${name}`} name={name} size={size} color={color ?? colors.text} />;
}
