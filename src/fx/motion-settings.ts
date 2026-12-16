import { useReducedMotion } from 'react-native-reanimated';
import { useFinance } from '@/store';

export function usePocketPalMotion() {
  const systemReduced = useReducedMotion();
  const { preferences } = useFinance();
  const mode = preferences.animationMode;
  return {
    mode,
    full: mode === 'full' && !systemReduced,
    reduced: mode === 'reduced' || systemReduced,
    off: mode === 'off',
  };
}
