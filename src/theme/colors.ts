export const colors = {
  bg: '#0D0D0D',
  surface: '#1A1A1A',
  surfaceElevated: '#2D2D2D',
  border: '#262626',
  gold: '#D4AF37',
  goldMuted: '#A8861E',
  blue: '#1E90FF',
  textPrimary: '#FFFFFF',
  textSecondary: '#E6E6E6',
  textMuted: '#A6A6A6',
  danger: '#E5484D',
  success: '#3DD68C',
  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof colors;
