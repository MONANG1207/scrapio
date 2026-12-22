import { Platform } from 'react-native';

export const Palette = {
  brandPrimary: '#0F4C5C',
  brandPrimaryDark: '#0A3642',
  brandAccent: '#0F766E',
  brandAccentSoft: '#CCFBF1',
  steel900: '#0F172A',
  steel700: '#334155',
  steel500: '#64748B',
  steel300: '#CBD5E1',
  steel200: '#E2E8F0',
  steel100: '#F1F5F9',
  surface: '#F8FAFC',
  card: '#FFFFFF',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  info: '#1D4ED8',
  infoSoft: '#DBEAFE',
} as const;

export const Colors = {
  light: {
    text: Palette.steel900,
    textSecondary: Palette.steel500,
    background: Palette.surface,
    backgroundElement: Palette.card,
    backgroundMuted: Palette.steel100,
    backgroundSelected: Palette.brandAccentSoft,
    border: Palette.steel200,
    primary: Palette.brandPrimary,
    accent: Palette.brandAccent,
    danger: Palette.danger,
    warning: Palette.warning,
    success: Palette.success,
  },
  dark: {
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    background: '#0B1220',
    backgroundElement: '#131C2E',
    backgroundMuted: '#1E293B',
    backgroundSelected: '#134E4A',
    border: '#243247',
    primary: '#2DD4BF',
    accent: '#14B8A6',
    danger: '#F87171',
    warning: '#FBBF24',
    success: '#4ADE80',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
});

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  full: 999,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 72 }) ?? 0;
export const MaxContentWidth = 800;
