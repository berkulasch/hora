export const colors = {
  // Surfaces — warm ivory light palette
  bg: '#FAFAF9',
  bgElevated: '#F5F5F4',
  surface: '#FFFFFF',
  surfaceElevated: '#F5F5F4',
  surfaceGlass: 'rgba(255, 255, 255, 0.94)',
  surfaceOverlay: 'rgba(255, 255, 255, 0.94)',

  // Borders & dividers
  border: '#E7E5E4',
  borderSubtle: '#F0EEEC',
  borderFocus: '#CA8A04',

  // Brand accent — refined gold
  gold: '#CA8A04',
  goldLight: '#D97706',
  goldMuted: '#A16207',
  goldSubtle: 'rgba(202, 138, 4, 0.14)',
  goldBorder: 'rgba(202, 138, 4, 0.28)',
  goldWash: 'rgba(202, 138, 4, 0.06)',

  // Text hierarchy
  textPrimary: '#0C0A09',
  textSecondary: '#292524',
  textMuted: '#57534E',
  textInverse: '#FAFAF9',

  // Semantic
  danger: '#DC2626',
  dangerSubtle: 'rgba(220, 38, 38, 0.10)',
  success: '#16A34A',
  successSubtle: 'rgba(22, 163, 74, 0.10)',
  info: '#2563EB',
  blue: '#2563EB',

  // Overlays — kept dark for photo scrims and modals
  overlay: 'rgba(12, 10, 9, 0.55)',
  overlayLight: 'rgba(12, 10, 9, 0.30)',
  scrim: 'rgba(12, 10, 9, 0.72)',

  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof colors;
