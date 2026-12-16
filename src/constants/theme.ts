import '@/global.css';
import { Platform, TextStyle } from 'react-native';

export type ThemeMode = 'light' | 'dark';

export type ColorPalette = {
  text: string;
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  textSecondary: string;
  accent: string;
  accentSoft: string;
  border: string;
  warning: string;
  chartGrid: string;
  chartBar: string;
  chartBarSecondary: string;
  positive: string;
  expense: string;
  savings: string;
  destructive: string;
};

export const Colors: Record<ThemeMode, ColorPalette> = {
  light: {
    text: '#18201C',
    background: '#F6F5F0',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#EAECE6',
    textSecondary: '#56645E',
    accent: '#1B4D41',
    accentSoft: '#DEEAE3',
    border: '#DFE3DC',
    warning: '#9E4D2B',
    chartGrid: '#E7EBE4',
    chartBar: '#215A4C',
    chartBarSecondary: '#94B4A9',
    positive: '#237A52',
    expense: '#A24F3B',
    savings: '#8A6B1C',
    destructive: '#A83E36',
  },
  dark: {
    text: '#E5ECE7',
    background: '#131614',
    backgroundElement: '#1B1F1C',
    backgroundSelected: '#242A25',
    textSecondary: '#859188',
    accent: '#4A9A7C',
    accentSoft: '#1D2A23',
    border: '#272E29',
    warning: '#C47857',
    chartGrid: '#1D241F',
    chartBar: '#4A9A7C',
    chartBarSecondary: '#2B4237',
    positive: '#72C39C',
    expense: '#D58A76',
    savings: '#D8B65A',
    destructive: '#E29A91',
  },
};

export const GlassColors: Record<ThemeMode, ColorPalette> = {
  light: {
    text: '#10271B',
    background: 'rgba(220,238,225,0.42)',
    backgroundElement: 'rgba(246,255,248,0.64)',
    backgroundSelected: 'rgba(34,112,68,0.14)',
    textSecondary: '#3E5D4A',
    accent: '#145E39',
    accentSoft: 'rgba(38,125,72,0.14)',
    border: 'rgba(31,91,55,0.22)',
    warning: '#9E4D2B',
    chartGrid: 'rgba(37,91,58,0.16)',
    chartBar: '#26734A',
    chartBarSecondary: 'rgba(69,145,98,0.68)',
    positive: '#237A52',
    expense: '#A24F3B',
    savings: '#8A6B1C',
    destructive: '#A83E36',
  },
  dark: {
    text: '#EDF8F0',
    background: 'rgba(2,5,3,0.56)',
    backgroundElement: 'rgba(12,24,17,0.76)',
    backgroundSelected: 'rgba(76,158,105,0.22)',
    textSecondary: '#A7BBAE',
    accent: '#83E3A7',
    accentSoft: 'rgba(71,165,104,0.20)',
    border: 'rgba(151,221,174,0.20)',
    warning: '#E8A078',
    chartGrid: 'rgba(145,203,161,0.16)',
    chartBar: '#67CC91',
    chartBarSecondary: 'rgba(86,154,111,0.66)',
    positive: '#8AE0AC',
    expense: '#E29A87',
    savings: '#E0C27A',
    destructive: '#E99B92',
  },
};

export type ThemeColor = keyof ColorPalette;

export const Fonts = Platform.select({
  ios: {
    sans: 'System',
    serif: 'Georgia',
    mono: 'Courier New',
  },
  android: {
    sans: 'Roboto',
    serif: 'serif',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display), system-ui, -apple-system, sans-serif',
    serif: 'var(--font-serif), Georgia, serif',
    mono: 'var(--font-mono), monospace',
  },
  default: {
    sans: 'System',
    serif: 'serif',
    mono: 'monospace',
  },
});

export const Typography = {
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700' as TextStyle['fontWeight'],
    letterSpacing: -0.8,
  },
  titleLarge: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700' as TextStyle['fontWeight'],
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600' as TextStyle['fontWeight'],
    letterSpacing: -0.4,
  },
  headline: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as TextStyle['fontWeight'],
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as TextStyle['fontWeight'],
    letterSpacing: -0.1,
  },
  bodyMedium: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500' as TextStyle['fontWeight'],
    letterSpacing: -0.1,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400' as TextStyle['fontWeight'],
    letterSpacing: 0,
  },
  captionMedium: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600' as TextStyle['fontWeight'],
    letterSpacing: 0,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700' as TextStyle['fontWeight'],
    letterSpacing: 1.2,
  },
} as const;

export const Spacing = {
  two: 2,
  four: 4,
  eight: 8,
  twelve: 12,
  sixteen: 16,
  twenty: 20,
  twentyFour: 24,
  thirtyTwo: 32,
} as const;
