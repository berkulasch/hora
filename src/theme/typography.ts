import { TextStyle } from 'react-native';
import { colors } from './colors';
import { fonts } from './fonts';

export const typography = {
  // Serif display scale — names of watches, people, screens
  hero: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 40,
    letterSpacing: -0.6,
    lineHeight: 44,
  } satisfies TextStyle,

  display: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 34,
    letterSpacing: -0.4,
    lineHeight: 38,
  } satisfies TextStyle,

  title: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 28,
    letterSpacing: -0.2,
    lineHeight: 32,
  } satisfies TextStyle,

  // Sans UI scale
  heading: {
    fontFamily: fonts.heading,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
    lineHeight: 22,
  } satisfies TextStyle,

  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 22,
  } satisfies TextStyle,

  bodyStrong: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  } satisfies TextStyle,

  caption: {
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
  } satisfies TextStyle,

  captionStrong: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  } satisfies TextStyle,

  micro: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 1.4,
    lineHeight: 14,
    textTransform: 'uppercase',
  } satisfies TextStyle,

  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1,
    lineHeight: 16,
    textTransform: 'uppercase',
  } satisfies TextStyle,


  // Prices, values, reference numbers — tabular so digits don't shift
  price: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.4,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  } satisfies TextStyle,

  number: {
    fontFamily: fonts.bodyMedium,
    fontVariant: ['tabular-nums'],
  } satisfies TextStyle,

  // Every watch price / value on screen (cards, shelf value, estimates).
  // Geist with lining tabular figures — never the Cormorant serif, whose
  // old-style figures make each digit sit at a different height. Spread it
  // and override only fontSize / lineHeight / color per use.
  money: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    fontVariant: ['lining-nums', 'tabular-nums'],
    color: colors.goldLight,
  } satisfies TextStyle,
};
