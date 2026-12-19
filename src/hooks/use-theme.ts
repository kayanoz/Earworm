import { useColorScheme } from 'react-native';

import { Colors, type Palette } from '@/constants/theme';

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}

export function useColors(): Palette {
  return Colors[useIsDark() ? 'dark' : 'light'];
}
