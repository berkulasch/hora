// Two families: Cormorant Garamond (display serif — catalog/auction feel) for
// hero titles and names, Geist for UI and body copy. Numbers use Geist with
// tabular figures so prices don't jitter while animating.
export const fonts = {
  display: 'CormorantGaramond_500Medium',
  displaySemiBold: 'CormorantGaramond_600SemiBold',
  displayBold: 'CormorantGaramond_700Bold',
  displayItalic: 'CormorantGaramond_500Medium_Italic',

  // Condensed all-caps titling face for the gold eyebrow lines
  // ("GOOD AFTERNOON", "0 PIECES", "HORA'S").
  titling: 'BebasNeue_400Regular',

  // Thin, wide-tracked capitals used only for the HORA wordmark (Logo.tsx).
  brand: 'Jura_300Light',

  heading: 'Geist_600SemiBold',
  headingBold: 'Geist_700Bold',
  headingRegular: 'Geist_400Regular',
  headingMedium: 'Geist_500Medium',
  body: 'Geist_400Regular',
  bodyMedium: 'Geist_500Medium',
  bodySemiBold: 'Geist_600SemiBold',
  bodyBold: 'Geist_700Bold',
} as const;
