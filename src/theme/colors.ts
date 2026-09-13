// Cold-luxury dark palette: smoke surfaces, chrome accent, no warm cast.
// The app ships a single (dark) theme; `app.json` userInterfaceStyle matches.
//
// Token names deliberately keep the historical `gold*` keys so the ~300 call
// sites keep working — `gold` now IS the chrome accent. New code should use
// the `accent*` aliases.
const CHROME = '#C9CED6';
const ACCENT_RGB = '201, 206, 214';
const INK_RGB = '9, 10, 12';

export const colors = {
  // Surfaces — layered smoke, each step ~+4% lightness
  bg: '#0B0C0E',
  bgElevated: '#121417',
  surface: '#15181C',
  surfaceElevated: '#1C2025',
  surfaceGlass: 'rgba(11, 12, 14, 0.92)',
  surfaceOverlay: 'rgba(21, 24, 28, 0.96)',

  // Borders & dividers — hairlines carry elevation on dark, shadows don't
  border: '#2A2F36',
  borderSubtle: '#1F2429',
  borderFocus: CHROME,

  // Brand accent — chrome
  accent: CHROME,
  accentMuted: '#9AA1AB',
  accentSubtle: `rgba(${ACCENT_RGB}, 0.10)`,
  accentBorder: `rgba(${ACCENT_RGB}, 0.24)`,
  accentWash: `rgba(${ACCENT_RGB}, 0.05)`,

  // Legacy aliases (same values as accent*) — keep until call sites migrate
  gold: CHROME,
  goldLight: '#E3E7EC',
  goldMuted: '#9AA1AB',
  goldSubtle: `rgba(${ACCENT_RGB}, 0.10)`,
  goldBorder: `rgba(${ACCENT_RGB}, 0.24)`,
  goldWash: `rgba(${ACCENT_RGB}, 0.05)`,

  // Text hierarchy — off-white, never pure
  textPrimary: '#F1F3F5',
  textSecondary: '#C3C8CF',
  textMuted: '#7E868F',
  textInverse: '#0B0C0E',

  // Semantic — desaturated to sit inside the smoke palette
  danger: '#E5484D',
  dangerSubtle: 'rgba(229, 72, 77, 0.14)',
  success: '#3DD68C',
  successSubtle: 'rgba(61, 214, 140, 0.14)',
  info: '#7DA2C8',
  blue: '#7DA2C8',

  // Overlays
  overlay: `rgba(${INK_RGB}, 0.66)`,
  overlayLight: `rgba(${INK_RGB}, 0.40)`,
  scrim: `rgba(${INK_RGB}, 0.80)`,

  transparent: 'transparent',
} as const;

// Categorical hues for user-labelled data (collection colors, allocation
// charts). Desaturated so they sit inside the smoke palette; order matters —
// index 0 is the default collection color.
export const categorical = [
  CHROME,     // chrome
  '#7DA2C8',  // steel blue
  '#7FB59A',  // sage
  '#A98FD1',  // dusty violet
  '#6FB8BE',  // teal
  '#D08A8E',  // rose
] as const;

export const DEFAULT_COLLECTION_COLOR: string = categorical[0];

export type ColorToken = keyof typeof colors;
