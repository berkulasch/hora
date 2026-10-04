// Warm-luxury dark palette: obsidian surfaces, champagne-gold accent, warm
// ivory text. The app ships a single (dark) theme; `app.json`
// userInterfaceStyle matches.
//
// `gold*` and `accent*` are the same champagne accent; both families stay so
// existing call sites keep working.
const GOLD = '#C8A96A';
const GOLD_RGB = '200, 169, 106';
const INK_RGB = '6, 6, 7';

export const colors = {
  // Surfaces — layered obsidian, each step ~+3% lightness, faint warm cast
  bg: '#0A0A0B',
  bgElevated: '#111113',
  surface: '#151517',
  surfaceElevated: '#1C1C1F',
  surfaceGlass: 'rgba(14, 14, 16, 0.72)',
  surfaceOverlay: 'rgba(21, 21, 23, 0.96)',

  // Borders & dividers — hairlines carry elevation on dark, shadows don't
  border: '#26262A',
  borderSubtle: '#1C1C20',
  borderFocus: GOLD,
  hairlineGold: `rgba(${GOLD_RGB}, 0.18)`,

  // Brand accent — champagne gold
  accent: GOLD,
  accentMuted: '#9C8452',
  accentSubtle: `rgba(${GOLD_RGB}, 0.12)`,
  accentBorder: `rgba(${GOLD_RGB}, 0.32)`,
  accentWash: `rgba(${GOLD_RGB}, 0.06)`,

  gold: GOLD,
  goldLight: '#E6D3A3',
  goldDeep: '#8E7444',
  goldMuted: '#9C8452',
  goldSubtle: `rgba(${GOLD_RGB}, 0.12)`,
  goldBorder: `rgba(${GOLD_RGB}, 0.32)`,
  goldWash: `rgba(${GOLD_RGB}, 0.06)`,

  // Text hierarchy — warm ivory, never pure white
  textPrimary: '#F2EEE6',
  textSecondary: '#BDB6A8',
  textMuted: '#7A746A',
  textInverse: '#0A0A0B',

  // Semantic — desaturated to sit inside the warm palette
  danger: '#E0625A',
  dangerSubtle: 'rgba(224, 98, 90, 0.14)',
  success: '#7FC29B',
  successSubtle: 'rgba(127, 194, 155, 0.14)',
  info: '#8FA9C4',
  blue: '#8FA9C4',

  // Overlays
  overlay: `rgba(${INK_RGB}, 0.66)`,
  overlayLight: `rgba(${INK_RGB}, 0.40)`,
  scrim: `rgba(${INK_RGB}, 0.80)`,

  transparent: 'transparent',
} as const;

// Gradient stops for expo-linear-gradient / Skia.
export const gradients = {
  // Polished-metal sheen for primary buttons and highlights
  goldSheen: ['#E6D3A3', '#C8A96A', '#8E7444'] as const,
  // Hero image → page background
  heroFade: ['rgba(10,10,11,0)', 'rgba(10,10,11,0.55)', '#0A0A0B'] as const,
  // Bottom vignette over card imagery so overlaid text stays legible
  vignette: ['rgba(6,6,7,0)', 'rgba(6,6,7,0.85)'] as const,
  // Subtle top-lit surface for cards
  surfaceLit: ['#1A1A1D', '#121214'] as const,
  // Ambient glow behind hero content
  goldGlow: [`rgba(${GOLD_RGB}, 0.22)`, `rgba(${GOLD_RGB}, 0)`] as const,
};

// Categorical hues for user-labelled data (collection colors, allocation
// charts). Muted jewel tones that sit beside champagne; order matters —
// index 0 is the default collection color.
export const categorical = [
  GOLD,       // champagne
  '#8FA9C4',  // steel blue
  '#8DB59C',  // sage
  '#A995CF',  // dusty violet
  '#7DB5B8',  // teal
  '#C98F8B',  // rose
] as const;

export const DEFAULT_COLLECTION_COLOR: string = categorical[0];

export type ColorToken = keyof typeof colors;
